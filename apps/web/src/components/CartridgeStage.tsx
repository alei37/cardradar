import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Box, CreditCard, Move3d, RotateCcw } from 'lucide-react';
import type { GameWithPrice } from '@cardradar/shared';
import { mediaUrl } from '../api';
import { useDominantColor } from '../hooks';
import { accentForSlug, clamp, cx } from '../utils';
import { McScore } from './McScore';
import { PriceSticker } from './PriceSticker';

interface CartridgeStageProps {
  game: GameWithPrice;
  variant?: 'hero' | 'detail';
}

type View = 'box' | 'cart';

const ROTATION = {
  box: { x: 7, y: -30 },
  cart: { x: 2, y: -16 },
};

export function CartridgeStage({ game, variant = 'hero' }: CartridgeStageProps) {
  const cover = mediaUrl(game.media.cover ?? game.media.coverSmall);
  const coverSmall = mediaUrl(game.media.coverSmall ?? game.media.cover);
  const icon = mediaUrl(game.media.icon ?? game.media.coverSmall ?? game.media.cover);
  const accent = useDominantColor(coverSmall, accentForSlug(game.slug));
  const [view, setView] = useState<View>('box');
  const [rotation, setRotation] = useState(ROTATION.box);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; baseX: number; baseY: number } | null>(
    null,
  );

  useEffect(() => {
    setRotation(ROTATION[view]);
  }, [view]);

  useEffect(() => {
    if (!cover) return;
    // Warm the detail/large cover once the stage is visible; it is the only heavy visual.
    const preload = new Image();
    preload.src = cover;
  }, [cover]);

  const reset = () => setRotation(ROTATION[view]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseX: rotation.x,
      baseY: rotation.y,
    };
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setRotation({
      x: clamp(drag.baseX - dy * 0.32, -34, 40),
      y: clamp(drag.baseY + dx * 0.5, -78, 78),
    });
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      setRotation((current) => ({
        ...current,
        y: clamp(current.y + (event.key === 'ArrowLeft' ? -8 : 8), -78, 78),
      }));
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      setRotation((current) => ({
        ...current,
        x: clamp(current.x + (event.key === 'ArrowUp' ? -6 : 6), -34, 40),
      }));
    } else if (event.key === '0' || event.key === 'r' || event.key === 'R') {
      reset();
    }
  };

  const style = {
    '--accent': accent,
    '--box-w': variant === 'hero' ? '232px' : '264px',
    '--box-h': variant === 'hero' ? '326px' : '370px',
    '--box-d': variant === 'hero' ? '38px' : '44px',
  } as CSSProperties;

  const title = game.titleZh;

  return (
    <div className={cx('cartridge-wrap', `stage-${variant}`)} style={style}>
      <div className="stage-bg" aria-hidden="true">
        <span className="stage-bg-blob" />
        <span className="stage-bg-ring ring-one" />
        <span className="stage-bg-ring ring-two" />
        <span className="stage-bg-dots" />
        <span className="stage-bg-spark spark-one">✦</span>
        <span className="stage-bg-spark spark-two">✦</span>
      </div>

      <div
        className={cx('stage', dragging && 'is-dragging')}
        tabIndex={0}
        role="group"
        aria-label={`${title} 的 3D 卡带展示。拖拽旋转，双击回正，方向键也可以旋转。`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={reset}
        onKeyDown={onKeyDown}
      >
        <div className="stage-shadow" aria-hidden="true" />
        <div
          className="stage-rig"
          style={{ transform: `rotateX(${rotation.x}deg) rotateY(${rotation.y}deg)` }}
          aria-hidden="true"
        >
          {view === 'box' ? (
            <div className="stage-object" key="box">
              <div className="game-box">
                <div className="box-face box-front">
                  {cover ? <img src={cover} alt="" draggable={false} /> : <span className="cover-fallback">{title}</span>}
                  <span className="box-front-tag">{game.platform === 'switch2' ? 'SWITCH 2' : 'SWITCH'}</span>
                  <span className="box-front-shine" />
                </div>
                <div className="box-face box-back">
                  <div className="box-back-top">
                    <span className="box-back-brand">CARD RADAR</span>
                    <span className="box-back-chip">NO. {game.titleId?.slice(-4) ?? '0000'}</span>
                  </div>
                  <div className="box-back-center">
                    {icon && <img src={icon} alt="" draggable={false} />}
                    <strong>{title}</strong>
                    <span>{game.titleOriginal}</span>
                  </div>
                  <div className="box-back-bottom">
                    <span>{game.publisher ?? 'Nintendo'}</span>
                    <span>{game.releaseDate?.slice(0, 4) ?? '—'}</span>
                  </div>
                </div>
                <div className="box-face box-right">
                  <span className="box-spine-top">{game.platform === 'switch2' ? 'SWITCH 2' : 'SWITCH'}</span>
                  <span className="box-spine-title">{title}</span>
                  <span className="box-spine-bottom">{game.platform === 'switch2' ? 'SWITCH 2' : 'NS'}</span>
                </div>
                <div className="box-face box-left" />
                <div className="box-face box-top" />
              </div>
            </div>
          ) : (
            <div className="stage-object" key="cart">
              <div className="game-cartridge">
                <span className="cart-notch" />
                <div className="cart-label">
                  {coverSmall && <img src={coverSmall} alt="" draggable={false} />}
                  <div className="cart-label-copy">
                    <span className="cart-label-kicker">{game.platform === 'switch2' ? 'NINTENDO SWITCH 2' : 'NINTENDO SWITCH'}</span>
                    <strong>{title}</strong>
                    <span className="cart-label-bottom">{game.platform === 'switch2' ? 'SWITCH 2' : 'SWITCH'} · GAME CARD</span>
                  </div>
                </div>
                <span className="cart-serial">HAC-008</span>
              </div>
            </div>
          )}
        </div>

        <div className="stage-stickers" aria-hidden="true">
          <McScore score={game.metacritic?.score} size="lg" label="MC" />
          {game.price?.finalPrice != null ? (
            <PriceSticker price={game.price} size="lg" />
          ) : (
            <span className="stage-note-sticker">
              <small>价格雷达</small>
              <strong>采集中</strong>
            </span>
          )}
        </div>
      </div>

      <div className="stage-controls">
        <div className="segmented" role="group" aria-label="展示形态">
          <button
            type="button"
            className={cx(view === 'box' && 'is-active')}
            onClick={() => setView('box')}
            aria-pressed={view === 'box'}
          >
            <Box size={15} /> 卡带盒
          </button>
          <button
            type="button"
            className={cx(view === 'cart' && 'is-active')}
            onClick={() => setView('cart')}
            aria-pressed={view === 'cart'}
          >
            <CreditCard size={15} /> 卡带
          </button>
        </div>
        <button type="button" className="icon-button stage-reset" onClick={reset} aria-label="回正视角" title="回正视角">
          <RotateCcw size={16} />
        </button>
        <span className="stage-hint">
          <Move3d size={14} /> 拖拽旋转 · 双击回正
        </span>
      </div>
    </div>
  );
}
