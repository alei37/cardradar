import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Clock3,
  CreditCard,
  Info,
  MapPin,
  MousePointerClick,
  ShieldCheck,
  ShoppingCart,
  Store,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  ArchiveShelfIcon,
  CartridgeCaseIcon,
  CouponTicketIcon,
  GameTagIcon,
  HumanVerifyIcon,
  KeyCardBadgeIcon,
  LowestPriceCrownIcon,
  NoPaymentIcon,
  PriceTrendIcon,
  SubsidyShieldIcon,
} from '../components/CardIcons';
import { useDocumentTitle } from '../hooks';

export function CouponGuidePage() {
  useDocumentTitle('拼多多领券说明 · CardRadar 卡带雷达');
  return (
    <div className="about-page">
      <div className="page-heading about-heading">
        <div>
          <span className="section-kicker">
            <CouponTicketIcon size={14} /> COUPON GUIDE
          </span>
          <h1>拼多多领券说明</h1>
          <p>
            页面上的到手参考价是怎么减出来的、券到底从哪来、为什么你和别人看到的价格不一样——这里一次说清楚。
            本站只做价格展示和横向比较，不代下单、不代付，也不提供代购。
          </p>
        </div>
      </div>

      <section className="about-section about-two-col">
        <div className="about-panel">
          <span className="section-kicker">
            <PriceTrendIcon size={13} /> PRICE MATH
          </span>
          <h2>价格是怎么算的</h2>
          <ul className="about-list">
            <li>
              <PriceTrendIcon size={16} />
              <div>
                <strong>页面标价</strong>
                <span>
                  拼多多商品详情页公开显示的价格，也是本站比价的起点。它只说明“这件商品现在标多少”，
                  不代表下单时实际要付多少。
                </span>
              </div>
            </li>
            <li>
              <CouponTicketIcon size={16} />
              <div>
                <strong>到手参考价</strong>
                <span>
                  详情页上的「¥214」这类数字，是商品页公开价格叠加页面可领优惠后的参考值，
                  假设页面上标出的券你都能领到。实际能不能领，取决于你的账号券包、地区和活动时间。
                </span>
              </div>
            </li>
            <li>
              <LowestPriceCrownIcon size={16} />
              <div>
                <strong>优惠前划线价</strong>
                <span>
                  商品页上被划掉的那个数字，例如「优惠前 ¥305」，通常是对比价或建议零售价，
                  用来显示折扣幅度。它既不是任何人的成交价，也不是本站记录的“收录以来最低”。
                </span>
              </div>
            </li>
            <li>
              <Info size={16} />
              <div>
                <strong>三者都不等于成交价</strong>
                <span>
                  页面标价、到手参考价、划线价都只是页面上的数字。你最终付多少，以拼多多结算页的
                  「实付款」为准。
                </span>
              </div>
            </li>
          </ul>
        </div>
        <div className="about-panel about-panel-dark">
          <span className="section-kicker">
            <SubsidyShieldIcon size={13} /> COUPON SOURCES
          </span>
          <h2>券从哪里来</h2>
          <ul className="about-list about-list-dark">
            <li>
              <SubsidyShieldIcon size={16} />
              <div>
                <strong>百亿补贴专区券</strong>
                <span>
                  百亿补贴活动页、品牌补贴页发放的消费券，通常限定品类和金额门槛，需要在活动页手动点领取。
                  名额、有效期和可用范围都由平台决定。
                </span>
              </div>
            </li>
            <li>
              <CouponTicketIcon size={16} />
              <div>
                <strong>店铺优惠券</strong>
                <span>
                  由具体店铺发放，只能在该店使用，常见「满 X 减 Y」的形式。部分店铺券要求关注店铺、
                  加入会员或满足一定金额才能领。
                </span>
              </div>
            </li>
            <li>
              <Clock3 size={16} />
              <div>
                <strong>平台券 / 秒杀券</strong>
                <span>
                  领券中心、限时秒杀和大促会场发放的通用券。门槛、有效期、可用范围各不相同，
                  通常不和百亿补贴券叠加，需要到对应入口领取。
                </span>
              </div>
            </li>
            <li>
              <Info size={16} />
              <div>
                <strong>支付立减是另一回事</strong>
                <span>
                  银行卡、花呗、云闪付的立减发生在支付环节，不在商品券里，金额也不固定。
                  本站只提示它可能存在，不会替你做任何支付相关操作。
                </span>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section className="about-section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">HOW TO CLAIM</span>
            <h2>一般是这样领的</h2>
          </div>
        </div>
        <div className="rules-grid">
          <article className="rule-card">
            <span className="rule-index">01</span>
            <span className="rule-tag">
              <MousePointerClick size={12} /> 第 1 步
            </span>
            <h3>商品页先找「领券」</h3>
            <p>
              打开商品详情页，价格下方通常有「领券」「领券购买」或「官方补贴」标识。店铺券挂在这里；
              百亿补贴商品往往已经把补贴算进标价，不需要额外领券。
            </p>
          </article>
          <article className="rule-card">
            <span className="rule-index">02</span>
            <span className="rule-tag">
              <BadgeCheck size={12} /> 第 2 步
            </span>
            <h3>领取，可能要过一次验证</h3>
            <p>
              点「领取」后，券会进入你的账号券包。部分活动券要求先完成拼多多的人机验证或关注店铺，
              这一步只能你本人操作，本站不会代领、代点。
            </p>
          </article>
          <article className="rule-card">
            <span className="rule-index">03</span>
            <span className="rule-tag">
              <ShoppingCart size={12} /> 第 3 步
            </span>
            <h3>结算页自动抵扣</h3>
            <p>
              提交订单前的结算页会按门槛、可用范围和券包自动计算组合。能不能叠、叠几张、减多少钱，
              结算页的优惠明细里会直接写出来。
            </p>
          </article>
          <article className="rule-card">
            <span className="rule-index">04</span>
            <span className="rule-tag">
              <ShieldCheck size={12} /> 第 4 步
            </span>
            <h3>核对实付款再决定</h3>
            <p>
              下单前看一眼「实付款」。页面标价、到手参考价和划线价都不是你的成交价，
              只有结算页显示的这个数才是。
            </p>
          </article>
        </div>
      </section>

      <section className="about-section about-two-col">
        <div className="about-panel">
          <span className="section-kicker">
            <MapPin size={13} /> WHY PRICES DIFFER
          </span>
          <h2>为什么同款价格不一样</h2>
          <ul className="about-list">
            <li>
              <UserRound size={16} />
              <div>
                <strong>账号差异</strong>
                <span>新用户、老用户、月卡用户能领的券不同，同一件商品差几十元很常见。</span>
              </div>
            </li>
            <li>
              <MapPin size={16} />
              <div>
                <strong>地区</strong>
                <span>收货地址会影响可领的地区消费券和部分活动资格，不同省份看到的价格可能不同。</span>
              </div>
            </li>
            <li>
              <Store size={16} />
              <div>
                <strong>库存与店铺</strong>
                <span>同款卡带有多家店铺在卖，百亿补贴价和普通店铺价本来就不同；库存紧张时价格也会变动。</span>
              </div>
            </li>
            <li>
              <Clock3 size={16} />
              <div>
                <strong>活动时间</strong>
                <span>秒杀、大促和整点券都有时间窗口，你看到的报价只是采集那一刻的价格。</span>
              </div>
            </li>
            <li>
              <CreditCard size={16} />
              <div>
                <strong>支付方式</strong>
                <span>不同银行卡、花呗或云闪付的立减能再减一点，但它不进商品券，也没有固定金额。</span>
              </div>
            </li>
          </ul>
        </div>
        <div className="about-panel">
          <span className="section-kicker">
            <CartridgeCaseIcon size={13} /> FORMAT CHECK
          </span>
          <h2>低价先看清是什么形态</h2>
          <ul className="about-list">
            <li>
              <CartridgeCaseIcon size={16} />
              <div>
                <strong>实体卡带</strong>
                <span>有盒子和卡带本体，可以二手转卖。本站只统计这种形态的报价，也是价格对比的唯一口径。</span>
              </div>
            </li>
            <li>
              <KeyCardBadgeIcon size={16} />
              <div>
                <strong>游戏兑换码</strong>
                <span>收到一串码，去 eShop 兑换成数字版游戏。没有实体、不能转卖，价格通常比卡带低。</span>
              </div>
            </li>
            <li>
              <UserRound size={16} />
              <div>
                <strong>数字版 / 共享账号</strong>
                <span>部分「超低价」卖的是账号共享或代激活，存在封号、被找回的风险，和买卡带不是一回事。</span>
              </div>
            </li>
            <li>
              <AlertTriangle size={16} />
              <div>
                <strong>低得离谱时先确认形态</strong>
                <span>
                  标题里写「下载码」「兑换码」「账号」的，都不是实体卡带，也不适合拿来和本站价格对比。
                </span>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section className="about-section">
        <div className="about-panel about-panel-dark">
          <span className="section-kicker">
            <ShieldCheck size={13} /> BOUNDARIES
          </span>
          <h2>本站的边界</h2>
          <ul className="about-list about-list-dark">
            <li>
              <Info size={16} />
              <div>
                <strong>只做展示</strong>
                <span>收录拼多多公开的商品与价格信息，整理成可比较的口径，方便你判断值不值得买。</span>
              </div>
            </li>
            <li>
              <NoPaymentIcon size={16} />
              <div>
                <strong>不代下单、不代付、不代购</strong>
                <span>
                  所有购买按钮只会跳到拼多多的外部页面。本站没有购物车、结算、代下单、代付或代购服务。
                </span>
              </div>
            </li>
            <li>
              <HumanVerifyIcon size={16} />
              <div>
                <strong>不承诺领得到券</strong>
                <span>
                  券的数量、门槛、地区和有效期都由平台决定，本站不对「一定能领到优惠」「一定是这个价」
                  作任何承诺，也不会替你领取。
                </span>
              </div>
            </li>
            <li>
              <GameTagIcon size={16} />
              <div>
                <strong>与拼多多、任天堂无隶属关系</strong>
                <span>
                  本站是独立的开源价格整理项目，不代表任何平台的官方口径；商品、商标与游戏内容归各自权利人所有。
                </span>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section className="about-section">
        <div className="about-final-card">
          <div>
            <span className="section-kicker">ONE LAST THING</span>
            <h2>券是加分项，价格才是底色。</h2>
            <p>
              领到券可以更便宜，但页面上的参考价永远只是参考。想直接看看现在有哪些卡带在打折，
              可以去卡带库按价格或折扣翻一翻，觉得合适再回拼多多核一下结算页。
            </p>
          </div>
          <Link to="/catalog" className="button button-secondary">
            <ArchiveShelfIcon size={16} /> 看看哪些卡带在打折 <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}
