/**
 * `@cardradar/pdd-core` 公共入口。
 *
 * M2.1 只提供纯逻辑层：契约、文件锁、会话状态机、领券编排、叠券预估与脱敏上报。
 * 所有页面交互都通过 `PddCoreAdapter` 注入，核心层不含任何浏览器依赖，
 * 也不含任何支付 / 下单 / 加购能力。
 */
export * from './contracts.js';
export * from './profile-lock.js';
export * from './session-machine.js';
export * from './claim-orchestrator.js';
export * from './estimator.js';
export * from './reporter.js';
