import { ArrowRight, Clock3, Database, History } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  AboutRadarEmblem,
  CouponTicketIcon,
  HumanVerifyIcon,
  LowestPriceCrownIcon,
  NoPaymentIcon,
  PriceTrendIcon,
  SubsidyShieldIcon,
} from '../components/CardIcons';
import { useDocumentTitle } from '../hooks';

const PRICE_RULES = [
  {
    title: '券前价',
    text: '拼多多商品页展示的券前标价（或搜索页的原始价格）。它不代表最终到手价，只作为对比基准。',
    tag: '基准',
    Icon: PriceTrendIcon,
  },
  {
    title: '券后参考价',
    text: '商品页展示的“券后”价格，通常是叠加了页面可见优惠后的参考值。是否真正能拿到，取决于账号持有的券与结算页。',
    tag: '到手参考',
    Icon: CouponTicketIcon,
  },
  {
    title: '收录以来最低',
    text: '从本站上线当天开始、所有已核实报价里的最低价。它不是历史全网最低，页面会始终标出记录起点。',
    tag: '真实采样',
    Icon: LowestPriceCrownIcon,
  },
  {
    title: '已核实',
    text: '只有来自拼多多官方百亿补贴活动页或商品详情页、且明确标注“官方补贴 / 百亿补贴”的报价才展示；搜索页的“百亿补贴优先”只是候选。',
    tag: '硬门槛',
    Icon: SubsidyShieldIcon,
  },
];

export function AboutPage() {
  useDocumentTitle('价格说明 · CardRadar 卡带雷达');
  return (
    <div className="about-page">
      <div className="page-heading about-heading">
        <div>
          <span className="section-kicker">
            <SubsidyShieldIcon size={14} /> METHODOLOGY
          </span>
          <h1>价格说明</h1>
          <p>把“这个价格是怎么来的”说清楚，比多放几个数字更重要。</p>
        </div>
      </div>

      <section className="about-hero-card">
        <div className="about-hero-icon">
          <AboutRadarEmblem size={58} />
        </div>
        <div>
          <span className="section-kicker">THE SHORT VERSION</span>
          <h2>我们只做三件事：收录卡带、观察价格、如实标注。</h2>
          <p>
            CardRadar 追踪拼多多百亿补贴的 Switch / Switch 2 实体卡带。价格来自官方百亿补贴活动页 / 商品页的公开信息，
            由采集器核对标识后入库；本站不提供支付、下单、代购、优惠券兑换或账号服务。
          </p>
          <div className="about-hero-actions">
            <Link to="/catalog" className="button button-primary">
              去逛卡带库 <ArrowRight size={16} />
            </Link>
            <Link to="/" className="button button-ghost">
              回到首页
            </Link>
          </div>
        </div>
      </section>

      <section className="about-section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">PRICE TERMS</span>
            <h2>四个价格词，别混着看</h2>
          </div>
        </div>
        <div className="rules-grid">
          {PRICE_RULES.map(({ title, text, tag, Icon }, index) => (
            <article className="rule-card" key={title}>
              <span className="rule-index">0{index + 1}</span>
              <span className="rule-tag">
                <Icon size={12} /> {tag}
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="about-section about-two-col">
        <div className="about-panel">
          <span className="section-kicker">
            <Database size={13} /> DATA SOURCES
          </span>
          <h2>数据从哪来</h2>
          <ul className="about-list">
            <li>
              <SubsidyShieldIcon size={16} />
              <div>
                <strong>价格</strong>
                <span>拼多多官方百亿补贴活动页与商品搜索 / 详情页；采集器核对“官方补贴 / 百亿补贴”标识后入库，券前与券后分别记录。活动页价格与详情页结算价可能不同，以结算页为准；本站不保存拼多多账号 Cookie 到云端。</span>
              </div>
            </li>
            <li>
              <SubsidyShieldIcon size={16} />
              <div>
                <strong>游戏资料</strong>
                <span>任天堂 eShop 元数据（经 Nlib 公开接口）、Metacritic 平台评分；官方宣传片来自 Nintendo YouTube 频道。中文简介为人工摘要，原文简介标注来源。</span>
              </div>
            </li>
            <li>
              <SubsidyShieldIcon size={16} />
              <div>
                <strong>媒体</strong>
                <span>游戏封面、Banner、图标与截图在抓取时转为 WebP 缩略图并缓存，来源为官方商店/媒体接口；如权利人要求下架请联系处理。</span>
              </div>
            </li>
          </ul>
        </div>
        <div className="about-panel about-panel-dark">
          <span className="section-kicker">
            <Clock3 size={13} /> UPDATE RHYTHM
          </span>
          <h2>价格什么时候更新</h2>
          <ul className="about-list about-list-dark">
            <li>
              <History size={16} />
              <div>
                <strong>价格有变化时</strong>
                <span>每次采集发现新价格都会写入一笔 observation，并刷新当天的最低价。</span>
              </div>
            </li>
            <li>
              <History size={16} />
              <div>
                <strong>价格没变化时</strong>
                <span>采集器每次运行都会留下采样；当前未内置定时器，部署侧可按约 6 小时调度。</span>
              </div>
            </li>
            <li>
              <History size={16} />
              <div>
                <strong>超过 7 天没见到</strong>
                <span>报价会标注为可能已失效，仍保留历史供参考；重新核实到有效报价后会恢复正常。</span>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section className="about-section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">BOUNDARIES</span>
            <h2>我们不做的事</h2>
          </div>
        </div>
        <div className="boundary-grid">
          <div className="boundary-card">
            <div className="boundary-card-head">
              <NoPaymentIcon size={20} />
              <strong>不支付、不下单</strong>
            </div>
            <p>所有购买按钮只会跳转到拼多多外部页面；没有购物车、结算、代购或充值。</p>
          </div>
          <div className="boundary-card">
            <div className="boundary-card-head">
              <PriceTrendIcon size={20} />
              <strong>不伪造历史</strong>
            </div>
            <p>不从别的平台搬价格，不用估算数字补空白；没有数据就显示“待采集”。</p>
          </div>
          <div className="boundary-card">
            <div className="boundary-card-head">
              <HumanVerifyIcon size={20} />
              <strong>不绕过验证</strong>
            </div>
            <p>遇到拼多多官方安全验证会暂停采集，等待人工完成，不自动破解或绕过。</p>
          </div>
          <div className="boundary-card">
            <div className="boundary-card-head">
              <CouponTicketIcon size={20} />
              <strong>不自动兑换积分</strong>
            </div>
            <p>后续桌面/DSH 领券功能只领免费安全券，不会自动使用会员积分兑换优惠券。</p>
          </div>
        </div>
      </section>

      <section className="about-section about-final">
        <div className="about-final-card">
          <div>
            <span className="section-kicker">ONE MORE THING</span>
            <h2>价格是参考，不是承诺。</h2>
            <p>
              拼多多的价格会受账号、券、地区、库存和活动影响。本站展示的是采集时刻的商品页公开信息，
              最终价格与可购买状态以拼多多结算页为准。发现价格异常或内容问题，欢迎反馈。
            </p>
          </div>
          <Link to="/catalog" className="button button-secondary">
            去挑一张卡带 <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}
