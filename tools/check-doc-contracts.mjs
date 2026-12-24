#!/usr/bin/env node
/**
 * 契约一致性校验：文档里出现的类型名 / 字段名必须与 `packages/pdd-core/src/contracts.ts` 一致。
 *
 * 规则（任一不满足即退出码 1）：
 * 1. `contracts.ts` 导出的每个类型 / 接口 / 常量的名字，必须出现在设计文档里；
 * 2. 每个接口的每个字段与方法名，必须出现在设计文档里；
 * 3. 文档里不允许出现 `TBD` / `TODO` / `待补充` 之类的占位符。
 *
 * 用法：`node tools/check-doc-contracts.mjs`
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONTRACTS = path.join(ROOT, 'packages/pdd-core/src/contracts.ts');
const DOC = path.join(ROOT, 'docs/architecture/multi-platform-coupon-design.md');

/** 生成器处理不了的泛型声明，改用固定名字匹配。 */
const EXTRA_TYPES = ['AdapterResult', 'NoForbiddenMembers', 'DshEvent'];

function splitTopLevel(text) {
  const clean = text
    .replace(/=>/g, '\u21d2')
    .replace(/\/\*\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of clean) {
    if ('({[<'.includes(ch)) depth += 1;
    else if (')}]>'.includes(ch)) depth = Math.max(0, depth - 1);
    if (ch === ';' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current);
  return parts.map((part) => part.replace(/\u21d2/g, '=>').replace(/\s+/g, ' ').trim()).filter(Boolean);
}

function parseContracts(source) {
  const names = new Set(EXTRA_TYPES);
  const fields = [];
  for (const match of source.matchAll(/export (?:interface|type|const) (\w+)/g)) {
    names.add(match[1]);
  }
  for (const match of source.matchAll(/export interface (\w+)[^{]*\{([\s\S]*?)\n\}/g)) {
    for (const member of splitTopLevel(match[2])) {
      const fieldMatch = member.match(/^([\w$]+)\??\s*[:(]/);
      if (fieldMatch) fields.push({ owner: match[1], field: fieldMatch[1] });
    }
  }
  return { names: [...names], fields };
}

function main() {
  const source = fs.readFileSync(CONTRACTS, 'utf8');
  const doc = fs.readFileSync(DOC, 'utf8');
  const { names, fields } = parseContracts(source);

  const missingNames = names.filter((name) => !new RegExp(`\\b${name}\\b`).test(doc));
  const missingFields = fields.filter(
    ({ owner, field }) => !new RegExp(`\\b${field}\\b`).test(doc) || !new RegExp(`\\b${owner}\\b`).test(doc),
  );
  const placeholders = [...doc.matchAll(/\b(TBD|TODO|FIXME)\b|待补充|待定字段/g)].map((match) => match[0]);

  const problems = [];
  if (missingNames.length > 0) problems.push(`文档缺少类型：${missingNames.join(', ')}`);
  if (missingFields.length > 0) {
    problems.push(
      `文档缺少字段：${missingFields.map(({ owner, field }) => `${owner}.${field}`).join(', ')}`,
    );
  }
  if (placeholders.length > 0) problems.push(`文档含占位符：${[...new Set(placeholders)].join(', ')}`);

  if (problems.length > 0) {
    console.error('[check-doc-contracts] 失败');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    `[check-doc-contracts] ok · ${names.length} 个类型 / ${fields.length} 个字段与设计文档一致`,
  );
}

main();
