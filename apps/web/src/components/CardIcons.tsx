import type { SVGProps } from 'react';

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

/* ============================================================================
 * A. 任天堂硬件与卡带形态图标 (Hardware & Cartridge Forms)
 * ============================================================================ */

/** 实体 Switch 卡带盒（105×170 细长比例 + 书脊折线 + 左上徽章框 + 高光折角） */
export function CartridgeCaseIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <rect x="4.5" y="2.25" width="15" height="19.5" rx="2.4" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeWidth="1.75" />
      <path d="M8.1 2.5V21.5" stroke="currentColor" strokeWidth="1.45" />
      <rect x="9.8" y="4.6" width="3.8" height="3.8" rx="0.9" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.2" />
      <path d="M10.2 13.5H16.6M10.2 16.4H14.8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" opacity="0.85" />
      <path d="M6.3 6.2V17.8" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" opacity="0.4" />
    </svg>
  );
}

/** 开盒视图（左壳透明卡扣 + 中轴书脊 + 右壳卡带托架与卡带轮廓） */
export function OpenCaseIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <rect x="2.25" y="4" width="19.5" height="16" rx="2.2" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeWidth="1.75" />
      <path d="M12 4.2V19.8" stroke="currentColor" strokeWidth="1.5" />
      {/* 左壳说明书卡扣 */}
      <path d="M5.1 7.2H8.9M5.1 16.8H8.9" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" opacity="0.65" />
      <rect x="5" y="9.4" width="4.4" height="5.2" rx="0.8" stroke="currentColor" strokeWidth="1.15" strokeDasharray="1.8 1.5" opacity="0.7" />
      {/* 右壳卡带槽与实体卡带 */}
      <path d="M14.7 8.1H18L19.1 9.2V15.5C19.1 16 18.7 16.4 18.2 16.4H14.7C14.2 16.4 13.8 16 13.8 15.5V9C13.8 8.5 14.2 8.1 14.7 8.1Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.35" />
      <path d="M15.8 14.5H17.1L16.45 15.4L15.8 14.5Z" fill="currentColor" />
    </svg>
  );
}

/** NS1 实体黑卡（21:31 比例 + 右上微缺口 + 内凹贴纸框 + 顶部印刷条 + 底部倒三角） */
export function NsCartridgeIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M5.5 4.2C5.5 3.1 6.4 2.25 7.5 2.25H15.3L18.5 5.45V19.8C18.5 20.9 17.6 21.75 16.5 21.75H7.5C6.4 21.75 5.5 20.9 5.5 19.8V4.2Z"
        fill="currentColor"
        fillOpacity="0.1"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <rect x="8" y="6.8" width="8" height="9.4" rx="1.2" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8.3 9.2H15.7" stroke="currentColor" strokeWidth="1.2" opacity="0.7" />
      <path d="M10.4 18.4H13.6L12 20.2L10.4 18.4Z" fill="currentColor" />
    </svg>
  );
}

/** Switch 2 完整红卡（带顶栏徽章条 + 右上缺口 + 双线标签框 + 底部三角） */
export function Ns2CartridgeIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M5.5 4.2C5.5 3.1 6.4 2.25 7.5 2.25H15.3L18.5 5.45V19.8C18.5 20.9 17.6 21.75 16.5 21.75H7.5C6.4 21.75 5.5 20.9 5.5 19.8V4.2Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <rect x="7.9" y="6.4" width="8.2" height="10" rx="1.3" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8.2 9.1H15.8" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10.4 12.1C10.4 11.4 11 11 11.9 11C12.8 11 13.4 11.4 13.4 12.1C13.4 12.7 12.9 13 12 13.5L10.5 14.5H13.6" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10.5 18.5H13.5L12 20.2L10.5 18.5Z" fill="currentColor" />
    </svg>
  );
}

/** Switch 2 双兼容卡带（前后错落双卡叠层，区分 NS2 完整卡与双世代兼容卡） */
export function Ns2HybridIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      {/* 后层 NS1 卡带 */}
      <path
        d="M4.2 5.4C4.2 4.5 4.9 3.8 5.8 3.8H12.4L14.8 6.2V17.4C14.8 18.3 14.1 19 13.2 19H5.8C4.9 19 4.2 18.3 4.2 17.4V5.4Z"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity="0.55"
        strokeLinejoin="round"
      />
      {/* 前层 NS2 卡带 */}
      <path
        d="M9.2 6.8C9.2 5.9 9.9 5.2 10.8 5.2H17.4L19.8 7.6V18.8C19.8 19.7 19.1 20.4 18.2 20.4H10.8C9.9 20.4 9.2 19.7 9.2 18.8V6.8Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M12.2 10.6H16.8M14.5 8.3V12.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M13.2 17.2H15.8L14.5 18.7L13.2 17.2Z" fill="currentColor" />
    </svg>
  );
}

/** Switch 2 钥匙卡（LP 开头 · 卡带轮廓内嵌精细钥匙与齿纹） */
export function KeyCardBadgeIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M5.2 4.2C5.2 3.1 6.1 2.25 7.2 2.25H15.4L18.8 5.65V19.8C18.8 20.9 17.9 21.75 16.8 21.75H7.2C6.1 21.75 5.2 20.9 5.2 19.8V4.2Z"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="9.4" r="2.6" stroke="currentColor" strokeWidth="1.65" />
      <circle cx="12" cy="9.4" r="0.7" fill="currentColor" />
      <path d="M12 12V17.4M12 14.3H14.5M12 16.4H13.9" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Nintendo Switch 掌机双 Joy-Con 图标 */
export function SwitchConsoleIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      {/* 左 Joy-Con */}
      <path d="M7.2 5.2H5.8C3.9 5.2 2.4 6.7 2.4 8.6V15.4C2.4 17.3 3.9 18.8 5.8 18.8H7.2V5.2Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
      <circle cx="5.1" cy="9.5" r="1.1" fill="currentColor" />
      {/* 中间屏幕 */}
      <rect x="7.2" y="5.2" width="9.6" height="13.6" stroke="currentColor" strokeWidth="1.65" />
      <rect x="9.1" y="7.4" width="5.8" height="9.2" rx="0.8" fill="currentColor" fillOpacity="0.12" />
      {/* 右 Joy-Con */}
      <path d="M16.8 5.2H18.2C20.1 5.2 21.6 6.7 21.6 8.6V15.4C21.6 17.3 20.1 18.8 18.2 18.8H16.8V5.2Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
      <circle cx="18.9" cy="14.2" r="1.1" fill="currentColor" />
    </svg>
  );
}

/** Nintendo Switch 2 掌机图标（宽屏 + 居中 2 徽记） */
export function Switch2ConsoleIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path d="M6.5 4.8H5.4C3.6 4.8 2.2 6.2 2.2 8V16C2.2 17.8 3.6 19.2 5.4 19.2H6.5V4.8Z" fill="currentColor" fillOpacity="0.26" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
      <rect x="6.5" y="4.8" width="11" height="14.4" stroke="currentColor" strokeWidth="1.65" />
      <path d="M17.5 4.8H18.6C20.4 4.8 21.8 6.2 21.8 8V16C21.8 17.8 20.4 19.2 18.6 19.2H17.5V4.8Z" fill="currentColor" fillOpacity="0.26" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
      <circle cx="4.5" cy="9.2" r="0.95" fill="currentColor" />
      <circle cx="19.5" cy="14.6" r="0.95" fill="currentColor" />
      <path d="M10.1 10.3C10.1 9.4 10.9 8.8 12 8.8C13.1 8.8 13.8 9.4 13.8 10.3C13.8 11.1 13.2 11.6 12.1 12.3L10.1 13.8H14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ============================================================================
 * B. 价格雷达、百亿补贴与优惠券图标 (Radar, Subsidy & Price)
 * ============================================================================ */

/** 卡带雷达扫描（双层同心环 + 45° 扫描扇区 + 回波点） */
export function PriceRadarIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="9.2" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="5.3" stroke="currentColor" strokeWidth="1.25" strokeDasharray="2.2 2" opacity="0.7" />
      <path d="M12 12L18.5 5.5A9.2 9.2 0 0 1 21.2 12H12Z" fill="currentColor" fillOpacity="0.24" />
      <path d="M12 12L18.5 5.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="12" cy="12" r="2.1" fill="currentColor" />
      <circle cx="16.4" cy="9.4" r="1.2" fill="currentColor" />
    </svg>
  );
}

/** 百亿补贴官方核实盾牌徽章 */
export function SubsidyShieldIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M12 2.4L19.4 5.2V11.3C19.4 16.1 16.3 19.9 12 21.6C7.7 19.9 4.6 16.1 4.6 11.3V5.2L12 2.4Z"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M8.7 12.1L11.1 14.5L15.8 9.6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 优惠券票据（左右半圆缺口 + 虚线撕口 + ¥ 符号） */
export function CouponTicketIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M3.2 6.8C3.2 5.9 3.9 5.2 4.8 5.2H19.2C20.1 5.2 20.8 5.9 20.8 6.8V9.7C19.6 9.7 18.6 10.7 18.6 12C18.6 13.3 19.6 14.3 20.8 14.3V17.2C20.8 18.1 20.1 18.8 19.2 18.8H4.8C3.9 18.8 3.2 18.1 3.2 17.2V14.3C4.4 14.3 5.4 13.3 5.4 12C5.4 10.7 4.4 9.7 3.2 9.7V6.8Z"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M14.8 5.8V18.2" stroke="currentColor" strokeWidth="1.25" strokeDasharray="2 2" opacity="0.65" />
      <path d="M8 8.8L9.8 11.2L11.6 8.8M9.8 11.2V15.4M8.1 12.4H11.5M8.1 14H11.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 收录以来最低 / 史低王冠勋章 */
export function LowestPriceCrownIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M3.5 16.5L5.2 7.8L9.6 11.4L12 5.8L14.4 11.4L18.8 7.8L20.5 16.5H3.5Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M4.5 19.5H19.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="13.8" r="1.2" fill="currentColor" />
    </svg>
  );
}

/** 券前/券后双线价格走势图图标 */
export function PriceTrendIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path d="M3.5 4.5V19.5H20.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      {/* 券前虚线 */}
      <path d="M6.5 9.2L11.2 8.2L15.6 10.6L19.2 8.8" stroke="currentColor" strokeWidth="1.25" strokeDasharray="2 2" strokeLinecap="round" opacity="0.6" />
      {/* 券后实线 */}
      <path d="M6.5 13.8L10.8 11.4L14.8 15.4L19.2 12.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="14.8" cy="15.4" r="2" fill="currentColor" />
    </svg>
  );
}

/** 精选/高分星芒徽章 */
export function GameTagIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M12 2.8L14.4 9.2L21 11.6L14.4 14L12 20.6L9.6 14L3 11.6L9.6 9.2L12 2.8Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <circle cx="18.6" cy="5.4" r="1.3" fill="currentColor" />
    </svg>
  );
}

/** 卡带收藏柜 / 卡带库图标（三盒并排立放卡带盒） */
export function ArchiveShelfIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <rect x="3.5" y="4.2" width="4.4" height="14.2" rx="1" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.6" />
      <rect x="9.8" y="3.2" width="4.4" height="15.2" rx="1" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeWidth="1.6" />
      <path d="M16.1 5.2L19.9 4.5L21.3 18.2L17.5 18.9L16.1 5.2Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M2.5 20.5H21.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M5.7 7.2V10.4M12 6.4V9.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/* ============================================================================
 * C. 游戏详情与安全边界图标 (Details & Boundaries)
 * ============================================================================ */

/** 任天堂 Direct 风格宣传片播放图标 */
export function TrailerDirectIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <rect x="2.6" y="4.6" width="18.8" height="14.8" rx="2.8" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.75" />
      <path d="M10.1 9.2L15.4 12L10.1 14.8V9.2Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M6.2 16.8H17.8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" opacity="0.55" />
    </svg>
  );
}

/** Metacritic 高分勋章图标 */
export function MetacriticMedalIcon({ size = 16, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <circle cx="12" cy="9.6" r="6.4" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
      <path d="M8.5 15.1L7.3 21.2L12 18.8L16.7 21.2L15.5 15.1" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 6.6L12.9 8.5L15 8.8L13.5 10.2L13.9 12.2L12 11.2L10.1 12.2L10.5 10.2L9 8.8L11.1 8.5L12 6.6Z" fill="currentColor" />
    </svg>
  );
}

/** 不支付 / 不下单安全边界图标 */
export function NoPaymentIcon({ size = 18, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <rect x="2.8" y="5.6" width="18.4" height="12.8" rx="2.4" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeWidth="1.75" />
      <path d="M3.2 9.8H20.8" stroke="currentColor" strokeWidth="1.6" />
      <path d="M6.2 14.4H10.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
      <path d="M4.2 19.8L19.8 4.2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

/** 人工安全验证 / 不绕过验证边界图标 */
export function HumanVerifyIcon({ size = 18, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M12 2.6L19.2 5.3V11.2C19.2 15.9 16.2 19.7 12 21.4C7.8 19.7 4.8 15.9 4.8 11.2V5.3L12 2.6Z"
        fill="currentColor"
        fillOpacity="0.1"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="9.4" r="2.1" stroke="currentColor" strokeWidth="1.55" />
      <path d="M8.6 15.6C9.2 13.9 10.5 13.1 12 13.1C13.5 13.1 14.8 13.9 15.4 15.6" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" />
    </svg>
  );
}

/* ============================================================================
 * D. 大尺寸精致插画级徽章 (Large Illustrations for Empty / 404 / Hero)
 * ============================================================================ */

/** 64×64 卡带雷达大徽章（用于 404 / 错误页 / 加载回波） */
export function RadarCartridgeEmblem({ size = 64, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true" {...props}>
      <circle cx="32" cy="32" r="28" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeWidth="1.6" strokeDasharray="4 4" />
      <circle cx="32" cy="32" r="20.5" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.45" />
      <path d="M32 32L51.5 17.5A24.5 24.5 0 0 1 56.5 32H32Z" fill="currentColor" fillOpacity="0.14" />
      <path d="M32 32L51.5 17.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.7" />
      {/* 居中 Switch 卡带 */}
      <path
        d="M21.5 18.8C21.5 16.9 23 15.4 24.9 15.4H37.2L42.5 20.7V45.2C42.5 47.1 41 48.6 39.1 48.6H24.9C23 48.6 21.5 47.1 21.5 45.2V18.8Z"
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <rect x="25.8" y="23.4" width="12.4" height="15.2" rx="2.2" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.7" />
      <path d="M26.2 27.6H37.8" stroke="currentColor" strokeWidth="1.6" />
      <path d="M29.4 42.1H34.6L32 45.3L29.4 42.1Z" fill="currentColor" />
      <circle cx="46.5" cy="24.5" r="2.6" fill="currentColor" />
    </svg>
  );
}

/** 64×64 空卡带收藏柜 + 放大镜插画（用于卡带库搜索无结果空状态） */
export function EmptyShelfIllustration({ size = 44, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true" {...props}>
      {/* 左侧立放卡带盒 */}
      <rect x="7" y="10" width="8.5" height="25" rx="1.8" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="2.1" />
      <path d="M11.2 15V21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      {/* 中间虚线空缺位 */}
      <rect x="19" y="10" width="9.5" height="25" rx="1.8" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3.2 2.6" opacity="0.65" />
      {/* 底部搁板 */}
      <path d="M4.5 38H34" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      {/* 右下放大镜 */}
      <circle cx="33.5" cy="26.5" r="7.2" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="2.2" />
      <path d="M38.8 31.8L43.5 36.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M31.2 26.5H35.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}

/** 56×56 价格说明 Hero 专属组合徽章（Switch 卡带 + 核实盾牌 + 雷达脉冲） */
export function AboutRadarEmblem({ size = 58, className, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true" {...props}>
      {/* 背景雷达弧 */}
      <path d="M12 20A24 24 0 0 1 52 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.35" />
      <path d="M18 14A18 18 0 0 1 46 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.6" />
      {/* 实体卡带主体 */}
      <path
        d="M16 17.5C16 15.6 17.6 14 19.5 14H36.8L43 20.2V48.5C43 50.4 41.4 52 39.5 52H19.5C17.6 52 16 50.4 16 48.5V17.5Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <rect x="21" y="23" width="16.5" height="17" rx="2.4" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M26.5 44.5H32.5L29.5 48.2L26.5 44.5Z" fill="currentColor" />
      {/* 右下核实盾牌角标 */}
      <path
        d="M46 31L55 34.4V41.5C55 47.1 51.4 51.5 46 53.5C40.6 51.5 37 47.1 37 41.5V34.4L46 31Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M42.2 42.2L44.9 44.9L50.2 39.4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
