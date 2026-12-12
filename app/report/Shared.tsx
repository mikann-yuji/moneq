import {useEffect,useState} from 'react'
import {call,Row,stamp,Status,dateJST} from '@/features/sharing/provider'
import type {Month} from '@/features/report/calculations'
import {Bars,Line,rate,signed,yen} from './Charts'
import {Overview} from './Reports'

type Snapshot={mine:Row[];other:Row[];myTime:number;otherTime:number}

function combine(rows:Row[],number:number,future:boolean):Month {
  const active=rows.length>0 && rows.every(r=>r.actual||r.estimated)
  const total=(field:'earned'|'variableTotal'|'fixedTotal'|'incomeBudget'|'fixedBudget'|'excluded')=>
    active?rows.reduce((a,r)=>a+r[field],0):0
  const earned=total('earned'),fixedTotal=total('fixedTotal'),spent=fixedTotal+total('variableTotal')
  return {number,future,active,actual:active&&rows.some(r=>r.actual),estimated:active&&rows.some(r=>r.estimated),
    earned,spent,fixedTotal,balance:earned-spent,excluded:total('excluded'),
    incomeBudget:total('incomeBudget'),fixedBudget:total('fixedBudget'),
    length:0,daily:[],variable:[],income:[],fixed:[]}
}
export function Shared({status,year,both}:{status:Status;year:number;both:boolean}){
  const [data,set]=useState<Snapshot>()
  const [failed,fail]=useState(false)
  const [retry,refresh]=useState(0)
  const [selected,select]=useState(0)
  useEffect(()=>{
    let valid=true
    fail(false)
    call<Snapshot>('read',{group:status.group,year}).then(r=>{if(valid)set(r)})
      .catch(()=>{if(valid){set(undefined);fail(true)}})
    return ()=>{valid=false}
  },[status.group,year,status.updated,retry])
  if(failed)return <button onClick={()=>refresh(n=>n+1)}>読み込めませんでした。再試行</button>
  if(!data)return <p>集計中…</p>
  const today=dateJST()
  const count=year===today.getFullYear()?today.getMonth()+1:12
  if(data.other.length<count)return <section>相手の同期を待っています。相手がアプリを開くと更新されます。</section>
  if(both&&data.mine.length<count)return <section>自分の同期を待っています。</section>
  const months=Array.from({length:12},(_,i)=>combine(i>=count?[]:both?[data.mine[i],data.other[i]]:[data.other[i]],i+1,i>=count))
  const active=months.filter(m=>m.active)
  const m=months[selected-1]||active.at(-1)
  let balance=0
  const cumulative=months.slice(0,count).map(r=>balance+=r.balance)
  const detail=(row:Row,label:string)=><div className="mt-2">
    <b>{label}{!row.actual?'（予算のみ）':''}</b>
    <p>収入 {yen(row.earned)} ／ 固定費 {yen(row.fixedTotal)} ／ 変動費 {yen(row.variableTotal)}</p>
    {row.estimated&&<p>うち予算 収入 {yen(row.incomeBudget)} ／ 固定費 {yen(row.fixedBudget)}</p>}
    {row.excluded>0&&<p>集計対象外 {row.excluded}件</p>}
  </div>
  return <>
    <section><h2>{both?'ふたり':status.name+' さん'}の年間レポート</h2>
      <p>集計対象 {active.length}か月 ／ 経過 {count}か月</p>
      {both&&<p>双方に記録または予算がある月を合算します。ふたりの間の送金・精算は相殺されません。</p>}
      <small>相手の更新 {stamp(data.otherTime)}{both&&' ／ 自分の更新 '+stamp(data.myTime)}</small>
    </section>
    {active.length?<Overview months={months}/>:<section>年間収支 — 集計可能な月がありません</section>}
    <section><h2>月別収支比較</h2>
      <Bars months={months} selected={m?.number||0} select={select}/>
      {active.some(r=>r.estimated)&&' ※ 予算使用'}
      {m?.active&&<div className="mt-4 rounded-xl bg-slate-50 p-3">
        <b>{m.number}月 {signed(m.balance)} ／ 貯蓄率 {rate(m.balance,m.earned)}</b>
        {both&&detail(data.mine[m.number-1],'自分')}
        {detail(data.other[m.number-1],status.name)}
      </div>}
    </section>
    {active.length>0&&<section><h2>累積収支</h2>
      <Line values={cumulative} unit="月" gaps={months.map(r=>!r.active)} select={i=>select(i+1)}/>
    </section>}
    <section><h2>月別収支一覧</h2>
      {months.map((r,i)=><button className="w-full text-left border-b border-slate-100 py-3" key={i}
        disabled={!r.active} onClick={()=>select(i+1)}>
        {r.number}月 {r.estimated?'※ ':''}
        {r.active?<><b>{signed(r.balance)}</b> ／ 累積 {signed(cumulative[i])}<br/>収入 {yen(r.earned)} ／ 支出 {yen(r.spent)}</>:
          r.future?'対象外':both&&[data.mine[i],data.other[i]].some(v=>v.actual||v.estimated)?'片方のみ（集計対象外）':'記録なし'}
      </button>)}
    </section>
  </>
}
