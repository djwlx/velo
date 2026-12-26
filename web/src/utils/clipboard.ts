export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 回退到 execCommand，兼容非安全上下文。
    }
  }
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片解码失败'));
    image.src = src;
  });
}

async function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('图片转换失败'));
      }
    }, 'image/png');
  });
}

async function blobToPng(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/png') return blob;
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await loadImage(objectUrl);
    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error('图片尺寸无效');
    }
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('当前环境不支持 Canvas');
    context.drawImage(image, 0, 0);
    return await canvasToPng(canvas);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function fetchImageAsPng(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return blobToPng(await response.blob());
}

/** 将完整图片以 PNG 写入系统剪贴板，其他应用可直接粘贴图片内容。 */
export async function copyImage(url: string): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    typeof document === 'undefined' ||
    typeof ClipboardItem === 'undefined' ||
    !navigator.clipboard?.write
  ) {
    return false;
  }

  let blobPromise: Promise<Blob> | null = null;
  const getBlobPromise = () => {
    blobPromise ??= fetchImageAsPng(url);
    return blobPromise;
  };

  try {
    // 在用户手势同步阶段调用 write，并传入 Promise 兼容 Safari 的剪贴板限制。
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': getBlobPromise() }),
    ]);
    return true;
  } catch {
    try {
      const blob = await getBlobPromise();
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob }),
      ]);
      return true;
    } catch {
      return false;
    }
  }
}
