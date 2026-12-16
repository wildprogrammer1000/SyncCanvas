import { isTrial } from "./demo";
import { assetId, storeImage, readImage } from "./asset-storage";
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  NotFoundException,
  Param,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import sharp from "sharp";
import { bearer, isDemo, permission } from "./access";

const types = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" };
async function authorizeAsset(board: string, auth: string, write = false) {
  if (isTrial(board))
    throw new ForbiddenException("체험 보드에서는 이미지 업로드가 제한됩니다.");
  if (!isDemo(board)) {
    const role = await permission(bearer(auth), board);
    if (write && role === "VIEWER") throw new ForbiddenException();
  } else if (write && process.env.SITE_URL)
    throw new ForbiddenException("공개 데모에서는 이미지 업로드가 제한됩니다.");
}

@Controller("boards/:board/assets")
export class AssetsController {
  @Post()
  @UseInterceptors(
    FileInterceptor("image", {
      limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  async upload(
    @Param("board") board: string,
    @Headers("authorization") auth: string,
    @UploadedFile() file?: { buffer: Buffer; mimetype: string },
  ) {
    await authorizeAsset(board, auth, true);
    if (!file?.buffer.length || !Object.values(types).includes(file.mimetype))
      throw new BadRequestException("PNG, JPEG, WebP 파일만 지원합니다.");
    const image = sharp(file.buffer, {
      limitInputPixels: 16000000,
      failOn: "warning",
    });
    let format: string;
    try {
      const meta = await image.metadata();
      format = meta.format;
      if (
        !Object.hasOwn(types, format) ||
        types[format as keyof typeof types] !== file.mimetype ||
        (meta.pages ?? 1) !== 1
      )
        throw Error();
      // Decode the complete file, not just the header, before retaining the original.
      await image.resize(1, 1).raw().toBuffer();
    } catch {
      throw new BadRequestException(
        "손상된 이미지이거나 1,600만 화소를 초과했습니다.",
      );
    }
    const id = assetId(file.buffer, format);
    await storeImage(board, id, file.mimetype, file.buffer);
    return { id };
  }
  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async download(
    @Param("board") board: string,
    @Headers("authorization") auth: string,
    @Param("id") id: string,
  ) {
    await authorizeAsset(board, auth);
    const match = /^[\w-]{43}\.(png|jpeg|webp)$/.exec(id);
    if (!match) throw new NotFoundException();
    const bytes = await readImage(board, id, match[1]!);
    return new StreamableFile(bytes, {
      type: types[match[1] as keyof typeof types],
    });
  }
}
