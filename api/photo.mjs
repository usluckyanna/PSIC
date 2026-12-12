import { readBody, reply } from '../server/http.mjs';
import { readNotePhoto } from '../server/requestAI.mjs';

const maxPhotoBytes = 2 * 1024 * 1024;
const maxBodyBytes = 3 * 1024 * 1024;
const prefix = 'data:image/jpeg;base64,';
const invalidPhoto = '无法读取这张照片。请选择清晰的 JPG、PNG 或 WebP 图片。';

export default async function photo(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return reply(res, 405, { error: { message: '请点击「识别照片文字」。' } });
  }

  let image;
  try {
    ({ image } = await readBody(req, maxBodyBytes));
  } catch {
    return reply(res, 400, { error: { message: invalidPhoto } });
  }
  const encoded = typeof image === 'string' && image.startsWith(prefix) ? image.slice(prefix.length) : '';
  if (!encoded || encoded.length > Math.ceil(maxPhotoBytes / 3) * 4 ||
      encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    return reply(res, 400, { error: { message: invalidPhoto } });
  }
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length < 5 || bytes.length > maxPhotoBytes ||
      bytes.readUIntBE(0, 3) !== 0xffd8ff || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) {
    return reply(res, 400, { error: { message: invalidPhoto } });
  }

  try {
    const { text, keyError } = await readNotePhoto(image);
    if (keyError) return reply(res, 502, { error: { message: keyError } });
    if (!text || !text.replaceAll('[看不清]', '').trim()) {
      return reply(res, 422, { error: { message: '照片中没有清楚的印刷文字。请重拍，或直接输入。' } });
    }
    if (text.length > 3000) {
      return reply(res, 422, { error: { message: '识别文字超过 3,000 字符。请裁剪到需要翻译的部分。' } });
    }
    return reply(res, 200, { text });
  } catch {
    return reply(res, 502, { error: { message: '暂时无法识别照片。请重试，或直接输入文字。' } });
  }
}
