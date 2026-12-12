// node --experimental-strip-types --test features/report/calculations.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { month, summary } from './calculations.ts'
const group = (amount, budget) => ({
  names:['a'],
  records: amount == null ? [] : [{Date:new Date(2024,1,1),PlainText:{Category:'a',Amount:amount}}],
  budgets: budget == null ? [] : [{PlainText:{Category:'a',Amount:budget}}]
})
const today = new Date(2024,1,29)
const data = {income:group(null,300000),fixed:group(null,80000),variable:group(40000,50000)}
test('未入力だけを補完し、変動費は実績を使用',()=>{
  const m = month(data,2024,2,today)
  assert.equal(m.balance,180000)
  assert.equal(m.daily.length,29)
  assert.equal(m.estimated,true)
  assert.equal(month({...data,fixed:group(0,80000)},2024,2,today).fixedTotal,0)
})
test('予算のみの月と未来月',()=>{
  const months = [1,2,3].map(n=>month(data,2024,n,today))
  assert.equal(months[2].active,false)
  assert.deepEqual(summary(months),{earned:600000,spent:200000,balance:400000,count:2,average:200000,onlyBudget:1})
})
test('未設定、重複、赤字',()=>{
  const variable = group(300)
  variable.records.push(variable.records[0])
  const m = month({variable,income:group(),fixed:group()},2024,2,today)
  assert.equal(m.excluded,1)
  assert.equal(m.balance,-300)
  assert.equal(m.estimated,false)
})
