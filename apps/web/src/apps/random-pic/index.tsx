import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type SyntheticEvent,
} from 'react';
import {
  IconArrowLeft,
  IconDelete,
  IconFolderOpen,
  IconRefresh,
} from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';

import { getFileDirectoryLocation } from '@/apps/files/utils';

import { Button, Modal } from '@douyinfe/semi-ui';
import { toast } from '@/lib/toast';
import { delete115Files, getRandomPic } from '@/services/pan115';
import type { RandomPicInfo } from '@/services/pan115';


const MIN_SCALE = 1;
const MAX_SCALE = 6;
const ZOOM_STEP = 1.5;
const WHEEL_SENSITIVITY = 0.004;
const DOUBLE_CLICK_SCALE = 2.5;

type Point = { x: number; y: number };

type View = {
  scale: number;
  x: number;
  y: number;
  imageWidth: number;
  imageHeight: number;
  viewWidth: number;
  viewHeight: number;
};

type PinchState = {
  distance: number;
  midpoint: Point;
};

type DragState = {
  pointerId: number;
  point: Point;
};

type LoadStatus = 'loading' | 'ready' | 'error';

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const pointDistance = (a: Point, b: Point): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

const pointMidpoint = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

const createView = (): View => ({
  scale: 1,
  x: 0,
  y: 0,
  imageWidth: 0,
  imageHeight: 0,
  viewWidth: window.innerWidth,
  viewHeight: window.innerHeight,
});

export function RandomPicPage() {
  const [, navigate] = useLocation();
  const [pic, setPic] = useState<RandomPicInfo | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const imageRef = useRef<HTMLImageElement>(null);
  const viewRef = useRef<View>(createView());
  const pointersRef = useRef(new Map<number, Point>());
  const pinchRef = useRef<PinchState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const loadIdRef = useRef(0);

  const applyTransform = useCallback(() => {
    const image = imageRef.current;
    const view = viewRef.current;
    if (!image) return;
    image.style.transform = `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`;
  }, []);

  const clampView = useCallback(() => {
    const view = viewRef.current;
    if (view.imageWidth <= 0 || view.imageHeight <= 0) return;

    if (view.scale <= MIN_SCALE) {
      view.scale = MIN_SCALE;
      view.x = 0;
      view.y = 0;
      return;
    }

    const fit = Math.min(
      view.viewWidth / view.imageWidth,
      view.viewHeight / view.imageHeight
    );
    const maxX = Math.max(
      0,
      (view.imageWidth * fit * view.scale - view.viewWidth) / 2
    );
    const maxY = Math.max(
      0,
      (view.imageHeight * fit * view.scale - view.viewHeight) / 2
    );
    view.x = clamp(view.x, -maxX, maxX);
    view.y = clamp(view.y, -maxY, maxY);
  }, []);

  const reset = useCallback(() => {
    const view = viewRef.current;
    view.scale = 1;
    view.x = 0;
    view.y = 0;
    applyTransform();
  }, [applyTransform]);

  const zoomAt = useCallback(
    (factor: number, clientX: number, clientY: number) => {
      const view = viewRef.current;
      if (view.imageWidth <= 0 || view.imageHeight <= 0) return;

      const nextScale = clamp(view.scale * factor, MIN_SCALE, MAX_SCALE);
      const applied = nextScale / view.scale;
      if (Math.abs(applied - 1) < 0.0001) return;

      const offsetX = clientX - view.viewWidth / 2;
      const offsetY = clientY - view.viewHeight / 2;
      view.x = offsetX - applied * (offsetX - view.x);
      view.y = offsetY - applied * (offsetY - view.y);
      view.scale = nextScale;

      clampView();
      applyTransform();
    },
    [applyTransform, clampView]
  );

  const zoomCenter = useCallback(
    (factor: number) => {
      const view = viewRef.current;
      zoomAt(factor, view.viewWidth / 2, view.viewHeight / 2);
    },
    [zoomAt]
  );

  const loadRandomPic = useCallback(async () => {
    const loadId = ++loadIdRef.current;
    setStatus('loading');
    setPic(null);
    reset();

    try {
      const next = await getRandomPic();
      if (loadId !== loadIdRef.current) return;
      setPic(next);
    } catch {
      if (loadId === loadIdRef.current) setStatus('error');
    }
  }, [reset]);

  useEffect(() => {
    void loadRandomPic();
  }, [loadRandomPic]);

  const handleDelete = async () => {
    if (!pic || deleting) return;

    setDeleting(true);
    try {
      await delete115Files({ ids: [pic.fileId], pickCodes: [pic.pickCode] });
      toast.add({ type: 'success', title: '删除成功' });
      setDeleteOpen(false);
      await loadRandomPic();
    } catch {
      // 请求层已经提示错误，保持对话框打开以便重试。
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    const handleResize = () => {
      const view = viewRef.current;
      view.viewWidth = window.innerWidth;
      view.viewHeight = window.innerHeight;
      reset();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [reset]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (deleteOpen || event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === 'Escape') {
        navigate('/');
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        void loadRandomPic();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        zoomCenter(ZOOM_STEP);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        zoomCenter(1 / ZOOM_STEP);
      } else if (event.key === '0') {
        event.preventDefault();
        reset();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteOpen, loadRandomPic, navigate, reset, zoomCenter]);

  useEffect(() => {
    const image = imageRef.current;
    if (!image) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      const factor = Math.exp(-event.deltaY * unit * WHEEL_SENSITIVITY);
      zoomAt(factor, event.clientX, event.clientY);
    };

    image.addEventListener('wheel', handleWheel, { passive: false });
    return () => image.removeEventListener('wheel', handleWheel);
  }, [pic, zoomAt]);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;

      event.currentTarget.setPointerCapture(event.pointerId);
      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });

      if (pointersRef.current.size >= 2) {
        const points = [...pointersRef.current.values()];
        const a = points[0]!;
        const b = points[1]!;
        pinchRef.current = {
          distance: pointDistance(a, b),
          midpoint: pointMidpoint(a, b),
        };
        dragRef.current = null;
        return;
      }

      dragRef.current = {
        pointerId: event.pointerId,
        point: { x: event.clientX, y: event.clientY },
      };
    },
    []
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!pointersRef.current.has(event.pointerId)) return;
      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });

      const view = viewRef.current;

      if (pointersRef.current.size >= 2 && pinchRef.current) {
        const points = [...pointersRef.current.values()];
        const a = points[0]!;
        const b = points[1]!;
        const previous = pinchRef.current;
        if (previous.distance <= 0) return;

        const distance = pointDistance(a, b);
        const midpoint = pointMidpoint(a, b);
        const nextScale = clamp(
          view.scale * (distance / previous.distance),
          MIN_SCALE,
          MAX_SCALE
        );
        const applied = nextScale / view.scale;

        const previousX = previous.midpoint.x - view.viewWidth / 2;
        const previousY = previous.midpoint.y - view.viewHeight / 2;
        const nextX = midpoint.x - view.viewWidth / 2;
        const nextY = midpoint.y - view.viewHeight / 2;

        view.x = nextX - applied * (previousX - view.x);
        view.y = nextY - applied * (previousY - view.y);
        view.scale = nextScale;

        pinchRef.current = { distance, midpoint };
        clampView();
        applyTransform();
        return;
      }

      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;

      view.x += event.clientX - drag.point.x;
      view.y += event.clientY - drag.point.y;
      drag.point = { x: event.clientX, y: event.clientY };

      clampView();
      applyTransform();
    },
    [applyTransform, clampView]
  );

  const handlePointerEnd = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      pointersRef.current.delete(event.pointerId);
      if (pointersRef.current.size < 2) pinchRef.current = null;

      if (pointersRef.current.size === 0) {
        dragRef.current = null;
        return;
      }

      const next = pointersRef.current.entries().next();
      if (!next.done) {
        dragRef.current = {
          pointerId: next.value[0],
          point: next.value[1],
        };
      }
    },
    []
  );

  const handleDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (viewRef.current.scale > MIN_SCALE) {
        reset();
      } else {
        zoomAt(DOUBLE_CLICK_SCALE, event.clientX, event.clientY);
      }
    },
    [reset, zoomAt]
  );

  const handleImageLoad = useCallback(
    (event: SyntheticEvent<HTMLImageElement>) => {
      const image = event.currentTarget;
      const view = viewRef.current;
      view.imageWidth = image.naturalWidth;
      view.imageHeight = image.naturalHeight;
      view.viewWidth = window.innerWidth;
      view.viewHeight = window.innerHeight;
      view.scale = 1;
      view.x = 0;
      view.y = 0;
      applyTransform();
      setStatus('ready');
    },
    [applyTransform]
  );

  const folderPath = pic?.pid ? getFileDirectoryLocation('115', pic.pid) : null;

  return (
    <main>
      <div
       
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onDoubleClick={handleDoubleClick}
      >
        {pic ? (
          <img
            key={pic.pickCode}
            ref={imageRef}
            src={pic.url}
            alt={pic.name || '随机图片'}
            draggable={false}
            decoding="async"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            onLoad={handleImageLoad}
            onError={() => setStatus('error')}
           
          />
        ) : null}
      </div>

      {status === 'error' ? (
        <div>
          <div>
            <p>图片加载失败</p>
            <Button
              theme="light" type="tertiary"
              icon={<IconRefresh />}
              onClick={() => void loadRandomPic()}
            >
              重新加载
            </Button>
          </div>
        </div>
      ) : null}

      <div>
        <Button
          theme="borderless" type="tertiary"
         
          onClick={() => navigate('/')}
          aria-label="返回"
        >
          <IconArrowLeft />
        </Button>

        <div>
          {folderPath ? (
            <Button
              theme="borderless" type="tertiary"
             
              onClick={() => navigate(folderPath)}
              aria-label="打开所在文件夹"
            >
              <IconFolderOpen />
            </Button>
          ) : null}
          {pic ? (
            <Button
              theme="borderless" type="tertiary"
             
              onClick={() => setDeleteOpen(true)}
              aria-label="删除这张图片"
            >
              <IconDelete />
            </Button>
          ) : null}
          <Button
            theme="borderless" type="tertiary"
           
            onClick={() => void loadRandomPic()}
            aria-label={status === 'loading' ? '加载中' : '换一张'}
          >
            <IconRefresh spin={status === 'loading'} />
          </Button>
        </div>
      </div>

      <Modal
        visible={deleteOpen}
        title="删除图片"
        centered
        okText="删除"
        cancelText="取消"
        confirmLoading={deleting}
        okButtonProps={{ type: 'danger' }}
        onCancel={() => setDeleteOpen(false)}
        onOk={() => void handleDelete()}
      >
        确定要删除「{pic?.name || '这张图片'}」吗？删除后将从 115 网盘中移除。
      </Modal>
    </main>
  );
}

export default RandomPicPage;
