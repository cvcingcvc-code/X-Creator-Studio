/**
 * 校验并清洗外部 HTTP(S) 链接，防止 javascript: / data: / vbscript: 等协议引发 Stored XSS。
 * 仅允许 http: 和 https: 协议；非法或危险链接返回空字符串。
 */
export function sanitizeHttpUrl(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * 校验配图字段（允许公网 http(s) 链接或 data:image/* Base64 图像），并限制最大体积。
 */
export function validateImageUrlInput(
  raw?: string | null,
  maxLength = 6 * 1024 * 1024
): { valid: boolean; value: string; reason?: string } {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { valid: true, value: '' };

  if (trimmed.length > maxLength) {
    return {
      valid: false,
      value: '',
      reason: '图片数据体积超过限制（建议上传 4MB 以内的 PNG/JPG/WebP 图片）'
    };
  }

  if (/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return { valid: true, value: trimmed };
  }

  const safeHttp = sanitizeHttpUrl(trimmed);
  if (safeHttp) {
    return { valid: true, value: safeHttp };
  }

  return {
    valid: false,
    value: '',
    reason: '仅支持 http/https 图片链接或合法的 Base64 图片数据'
  };
}
