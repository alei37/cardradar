import { ArrowRight, Clock3, Database, Github, History, Mail } from 'lucide-react';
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
    title: '页面标价',
    text: '拼多多商品页展示的页面标价（或搜索页的原始价格），只用于对比优惠力度，不代表最终到手价。',
    tag: '基准',
    Icon: PriceTrendIcon,
  },
  {
    title: '到手参考价',
    text: '百亿补贴到手价通常是页面标价叠加页面可领取的最高优惠后的参考值（如平台券、品牌补贴、支付优惠等）。实际能否拿到取决于账号券包、地区和结算页，不保证人人可得；普通店铺价单独标注，同样以结算页为准。',
    tag: '到手参考',
    Icon: CouponTicketIcon,
  },
  {
    title: '收录以来最低',
    text: '从本站收录当天开始、百亿补贴已核实报价里的最低到手参考价。它不是历史全网最低，页面会始终标出记录起点。',
    tag: '真实采样',
    Icon: LowestPriceCrownIcon,
  },
  {
    title: '已核实（百亿补贴）',
    text: '只有来自拼多多官方百亿补贴活动页或商品详情页、且明确标注“官方补贴 / 百亿补贴”的报价才进入“已核实”口径；搜索页的“百亿补贴优先”只是候选。普通店铺报价会收录并单独标注，但不冒充补贴价。',
    tag: '口径分开',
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
          <p>把“这个价格是怎么来的、能不能拿到”说清楚，比多放几个数字更重要。</p>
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
            CardRadar 追踪 Switch / Switch 2 实体卡带的拼多多参考价，并汇总 Nintendo eShop 数字版价格与社区历史记录。实体价格来自百亿补贴活动页、商品页或普通店铺的公开信息，由采集器核对标识后入库；本站不提供支付、下单、代购、优惠券兑换或账号服务。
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
            <h2>四个价格口径，分开看</h2>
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
        <p className="about-panel-text">
          这些数字怎么减出来的、券从哪来、为什么同款价格不一样，见{' '}
          <Link to="/coupon-guide" className="text-link">
            拼多多领券说明 →
          </Link>
        </p>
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
                <span>拼多多百亿补贴活动页与商品搜索 / 详情页；普通店铺报价也会收录并单独标注。页面标价与到手参考价分别记录，活动页价格与详情页结算价可能不同，以结算页为准；本站不保存拼多多账号 Cookie 到云端。</span>
              </div>
            </li>
            <li>
              <SubsidyShieldIcon size={16} />
              <div>
                <strong>数字版价格</strong>
                <span>Nintendo eShop 官方价格接口（US / HK / JP / GB），按当地货币展示并附人民币估算；人民币金额按采集时汇率折算，仅用于跨区比较，最终以 eShop 结算页为准。</span>
              </div>
            </li>
            <li>
              <SubsidyShieldIcon size={16} />
              <div>
                <strong>游戏资料</strong>
                <span>任天堂 eShop 元数据（经 Nlib 公开接口）、Metacritic 平台评分；封面来自任天堂官方商店与 GameTDB；官方宣传片来自 Nintendo YouTube / Bilibili。中文简介为人工摘要，原文简介标注来源。</span>
              </div>
            </li>
            <li>
              <SubsidyShieldIcon size={16} />
              <div>
                <strong>社区历史价</strong>
                <span>小黑盒用户 @笼中雀sama 的《Switch 好价卡带》公开帖子，经公开镜像整理；只作为历史参考，不覆盖每日核实报价。</span>
              </div>
            </li>
            <li>
              <SubsidyShieldIcon size={16} />
              <div>
                <strong>媒体与 3D 模型</strong>
                <span>游戏封面、Banner、图标与截图在抓取时转为 WebP 缩略图并缓存，来源为官方商店/媒体接口；3D 卡带模型来自 <a href="https://github.com/GuLu-Mi/NSVault" target="_blank" rel="noreferrer noopener">NS Vault</a>（MIT）。如权利人要求下架请联系处理。</span>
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
                <span>每次采集发现新价格都会写入一笔记录，并刷新当天的最低价。</span>
              </div>
            </li>
            <li>
              <History size={16} />
              <div>
                <strong>价格没变化时</strong>
                <span>采集器每次运行仍会留下采样；实体价按部署侧定时器分批补采，eShop 数字版价每日同步。</span>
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
            <p>实体卡带价只记录采集到的真实报价，不用估算填空白；没有数据就显示“暂无报价”。数字版价来自 eShop 官方接口，社区历史价单独标注来源。</p>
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

      <section className="about-section">
        <div className="about-two-col">
          <div className="about-panel">
            <span className="section-kicker">
              <Github size={13} /> OPEN SOURCE
            </span>
            <h2>代码是开源的</h2>
            <p className="about-panel-text">
              CardRadar 的代码以 MIT 许可证开源在 GitHub。如果这个页面帮你省了比价的时间，欢迎去仓库点个 star，
              这是对它最直接的鼓励。
            </p>
            <div className="about-hero-actions">
              <a
                className="button button-primary"
                href="https://github.com/alei37/cardradar"
                target="_blank"
                rel="noreferrer noopener"
              >
                <Github size={16} /> 去 GitHub 点 star
              </a>
              <a
                className="button button-ghost"
                href="mailto:alei37@qq.com"
              >
                侵权联系 alei37@qq.com
              </a>
            </div>
          </div>
          <div className="about-panel about-panel-dark">
            <span className="section-kicker">
              <Mail size={13} /> CONTACT
            </span>
            <h2>版权与联系</h2>
            <ul className="about-list about-list-dark">
              <li>
                <Mail size={16} />
                <div>
                  <strong>侵权处理</strong>
                  <span>
                    站内游戏封面、简介、截图与商标归各自权利人所有。若你认为本站内容侵犯了你的权利，请邮件至{' '}
                    <a href="mailto:alei37@qq.com">alei37@qq.com</a>，说明具体页面与权利依据，我们会尽快核实并处理。
                  </span>
                </div>
              </li>
              <li>
                <Github size={16} />
                <div>
                  <strong>问题与建议</strong>
                  <span>
                    数据错误、价格异常或功能建议，欢迎到{' '}
                    <a href="https://github.com/alei37/cardradar/issues" target="_blank" rel="noreferrer noopener">
                      GitHub Issues
                    </a>{' '}
                    提交，也可以直接发邮件。
                  </span>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
