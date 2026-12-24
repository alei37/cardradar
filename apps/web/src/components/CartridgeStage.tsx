import type { CSSProperties } from 'react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Move3d, RotateCcw } from 'lucide-react';
import type { CardType, GameWithPrice } from '@cardradar/shared';
import { defaultCardTypeForPlatform } from '@cardradar/shared';
import { mediaUrl } from '../api';
import { useDominantColor } from '../hooks';
import { accentForSlug, cx } from '../utils';
import {
  CartridgeCaseIcon,
  KeyCardBadgeIcon,
  Ns2CartridgeIcon,
  Ns2HybridIcon,
  NsCartridgeIcon,
  OpenCaseIcon,
} from './CardIcons';
import { McScore } from './McScore';
import { PriceSticker } from './PriceSticker';
import type { StageViewMode } from './SwitchStage3D';

const SwitchStage3D = lazy(() =>
  import('./SwitchStage3D').then((mod) => ({ default: mod.SwitchStage3D })),
);

interface CartridgeStageProps {
  game: GameWithPrice;
  variant?: 'hero' | 'detail';
  activeCardType?: CardType;
  /** 该游戏实际存在的卡带形态（可由详情页的 variants 传入）。 */
  extraCardTypes?: CardType[];
}

const PREVIEW_TYPES: { value: CardType; label: string }[] = [
  { value: 'ns1', label: 'NS1 黑卡' },
  { value: 'ns2_full', label: 'NS2 红卡' },
  { value: 'ns2_hybrid', label: 'NS2 双兼容' },
  { value: 'key_card', label: '钥匙卡' },
];

function CardTypeIcon({ cardType, size }: { cardType: CardType; size: number }) {
  if (cardType === 'key_card') return <KeyCardBadgeIcon size={size} />;
  if (cardType === 'ns2_full') return <Ns2CartridgeIcon size={size} />;
  if (cardType === 'ns2_hybrid') return <Ns2HybridIcon size={size} />;
  return <NsCartridgeIcon size={size} />;
}

export function CartridgeStage({ game, variant = 'hero', activeCardType, extraCardTypes }: CartridgeStageProps) {
  const cover = mediaUrl(game.media.cover ?? game.media.coverSmall);
  const coverSmall = mediaUrl(game.media.coverSmall ?? game.media.cover);
  const icon = mediaUrl(game.media.icon ?? game.media.coverSmall ?? game.media.cover);
  const accent = useDominantColor(coverSmall, accentForSlug(game.slug));
  const defaultType = activeCardType ?? game.cardType ?? defaultCardTypeForPlatform(game.platform);
  const availableTypes = useMemo(() => {
    const set = new Set<CardType>(game.cardTypes?.length ? game.cardTypes : [game.cardType ?? defaultCardTypeForPlatform(game.platform)]);
    for (const type of game.price?.cardTypes ?? []) set.add(type);
    for (const type of extraCardTypes ?? []) set.add(type);
    if (activeCardType) set.add(activeCardType);
    const ordered = PREVIEW_TYPES.filter((item) => set.has(item.value));
    return ordered.length > 0 ? ordered : [{ value: defaultType, label: defaultType }];
  }, [activeCardType, defaultType, extraCardTypes, game.cardType, game.cardTypes, game.price?.cardTypes]);

  const [mode, setMode] = useState<StageViewMode>('box');
  const [previewCardType, setPreviewCardType] = useState<CardType>(defaultType);
  const [resetToken, setResetToken] = useState(0);

  useEffect(() => {
    const preferred = availableTypes.some((item) => item.value === defaultType)
      ? defaultType
      : availableTypes[0]!.value;
    setPreviewCardType(preferred);
  }, [availableTypes, defaultType, game.slug]);

  const style = {
    '--accent': accent,
  } as CSSProperties;

  return (
    <div className={cx('cartridge-wrap', `stage-${variant}`)} style={style}>
      <div className="stage-bg" aria-hidden="true">
        <span className="stage-bg-blob" />
        <span className="stage-bg-ring ring-one" />
        <span className="stage-bg-ring ring-two" />
        <span className="stage-bg-dots" />
      </div>

      <div
        className="stage stage-3d"
        role="group"
        aria-label={`${game.titleZh} 的 3D 卡带展示。支持 360 度拖拽旋转、开盒查看、双击回正。`}
      >
        <div className="stage-shadow" aria-hidden="true" />
        <Suspense
          fallback={
            <div className="stage-loading-shell">
              {coverSmall && <img src={coverSmall} alt={game.titleZh} />}
            </div>
          }
        >
          <SwitchStage3D
            titleZh={game.titleZh}
            titleOriginal={game.titleOriginal}
            publisher={game.publisher}
            releaseYear={game.releaseDate?.slice(0, 4)}
            titleId={game.titleId}
            coverUrl={cover}
            iconUrl={icon}
            cardType={previewCardType}
            mode={mode}
            resetToken={resetToken}
          />
        </Suspense>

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
            className={cx(mode === 'box' && 'is-active')}
            onClick={() => setMode('box')}
            aria-pressed={mode === 'box'}
          >
            <CartridgeCaseIcon size={15} /> 卡带盒
          </button>
          <button
            type="button"
            className={cx(mode === 'open' && 'is-active')}
            onClick={() => setMode('open')}
            aria-pressed={mode === 'open'}
          >
            <OpenCaseIcon size={15} /> 开盒
          </button>
          <button
            type="button"
            className={cx(mode === 'cart' && 'is-active')}
            onClick={() => setMode('cart')}
            aria-pressed={mode === 'cart'}
          >
            <CardTypeIcon cardType={previewCardType} size={15} /> 卡带
          </button>
        </div>

        {availableTypes.length > 1 && (
          <div className="segmented segmented-subtle" role="group" aria-label="卡带外壳形态">
            {availableTypes.map((item) => (
              <button
                key={item.value}
                type="button"
                className={cx(
                  previewCardType === item.value && 'is-active',
                  item.value === 'key_card' && 'is-keycard-btn',
                )}
                onClick={() => setPreviewCardType(item.value)}
                aria-pressed={previewCardType === item.value}
              >
                <CardTypeIcon cardType={item.value} size={13} />
                {item.label}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          className="icon-button stage-reset"
          onClick={() => setResetToken((n) => n + 1)}
          aria-label="回正视角"
          title="回正视角"
        >
          <RotateCcw size={15} />
        </button>
        <span className="stage-hint">
          <Move3d size={14} /> 360° 拖拽 · 双击回正
        </span>
      </div>
    </div>
  );
}
