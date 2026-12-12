import { useState } from 'react'
import { Month, sum, summary } from '@/features/report/calculations'
import { Bars, Line, rate, signed, yen } from './Charts'

const cumulative=(list:number[])=>list.map((_,i)=>sum(list.slice(0,i+1)))

export function Overview({months,previous}:{months:Month[];previous?:Month}) {
  const s=summary(months)
  const annual=months.length>1
  const excluded=sum(months.map(m=>m.excluded))
  return <>
    <section className="!bg-emerald-900 text-white">
      <p>{annual?'年間':'月間'}収支</p>
      <strong className="block text-3xl my-2">{signed(s.balance)}</strong>
      <div className="flex flex-wrap gap-4 my-4">{['収入','支出','貯蓄率'].map((label,i)=>
        <div key={label}><small className="text-emerald-100">{label}</small><br/>{[yen(s.earned),yen(s.spent),rate(s.balance,s.earned)][i]}</div>)}</div>
      {annual?<p>月平均 {s.average===null?'—':signed(s.average)} ／ {s.count}か月（うち予算のみ{s.onlyBudget}か月）</p>:
        <p>前月全体との差 {previous?.active?signed(s.balance-previous.balance):'—'} {previous?.estimated?'※ 前月に予算使用':''}</p>}
    </section>
    {months.some(m=>m.estimated)&&<section className="!bg-amber-50 text-amber-950">
      <b>※ 予算使用</b> 未入力の固定費・収入には現在の予算を使用しています。
      <p className="my-1">予算分 収入 {yen(sum(months.map(m=>m.incomeBudget)))} ／ 固定費 {yen(sum(months.map(m=>m.fixedBudget)))}</p>
      <small>予算を変更すると過去の集計も変わります。記録開始前の月も含む場合があります。</small>
    </section>}
    {excluded>0&&<p>現在のカテゴリ・日付と一致しないか重複した記録を{excluded}件除外しました。</p>}
  </>
}

function Breakdown({m}:{m:Month}) {
  return <>
    {!m.actual&&<p className="text-amber-800">予算のみ・変動費の記録なし</p>}
    <p>収入 {yen(m.earned)} ／ 固定費 {yen(m.fixedTotal)} ／ 変動費 {yen(m.spent-m.fixedTotal)}</p>
    <details className="mt-2"><summary>収入と固定費の内訳</summary>
      {[m.income,m.fixed].map((rows,i)=>rows.map(r=><p key={i+r.name}>
        {i?'固定費':'収入'}・{r.name} {r.estimated?yen(r.amount)+' ※予算使用':r.count?yen(r.amount):'未入力・予算未設定'}
      </p>))}
    </details>
  </>
}

export function Annual({months,open,initial}:{months:Month[];open:(n:number)=>void;initial:number}) {
  const [selected,select]=useState(initial)
  const m=months[selected-1]
  const s=summary(months)
  const ranking=(['variable','fixed'] as const).flatMap(kind=>months[0][kind].map((r,i)=>({
    name:(kind==='fixed'?'固定費':'変動費')+'・'+r.name,
    amount:sum(months.map(row=>row[kind][i].amount)),
    estimated:months.some(row=>row[kind][i].estimated)
  }))).filter(r=>r.amount!==0).sort((a,b)=>b.amount-a.amount)
  return <>
    <Overview months={months}/>
    <section><h2>月別収支比較</h2>
      <Bars months={months} selected={selected} select={select}/>
      {months.some(row=>row.estimated)&&<small> ※ 予算使用</small>}
      {m?.active&&<div className="mt-4 rounded-xl bg-slate-50 p-3">
        <b>{selected}月 収支 {signed(m.balance)} 貯蓄率 {rate(m.balance,m.earned)}</b>
        <p>支出 {yen(m.spent)}</p><Breakdown m={m}/>
        <button className="mt-3 font-bold text-emerald-800" onClick={()=>open(selected)}>この月を見る →</button>
      </div>}
    </section>
    <section><h2>累積収支 {months.some(row=>row.estimated)&&'※ 予算使用'}</h2>
      <Line values={cumulative(months.filter(row=>!row.future).map(row=>row.balance))} unit="月" select={i=>select(i+1)}/>
    </section>
    <section><h2>月別収支一覧</h2>
      {months.map(row=><button key={row.number} disabled={!row.active} onClick={()=>open(row.number)}
        className="w-full flex flex-wrap justify-between gap-2 border-b border-slate-100 py-3 text-left aria-pressed:bg-emerald-50" aria-pressed={selected===row.number}>
        <b>{row.number}月{row.estimated?'※':''}</b>
        {row.active?<><span>収入 {yen(row.earned)}</span><span>支出 {yen(row.spent)}</span>
          <b className={row.balance<0?'text-red-700':'text-emerald-700'}>{signed(row.balance)}</b>
          {!row.actual&&<small>予算のみ・変動費の記録なし</small>}</>:row.future?'対象外':'記録なし'}
      </button>)}
      <p className="mt-3 font-bold">合計 収入 {yen(s.earned)} 支出 {yen(s.spent)} 収支 {signed(s.balance)}</p>
    </section>
    <section><h2>年間支出ランキング</h2>
      {ranking.map((r,i)=><p className="py-2" key={r.name}>{i+1}. {r.name} {yen(r.amount)} {r.estimated?'※予算使用':''}</p>)}
      {!ranking.length&&'支出なし'}
    </section>
  </>
}

export function Monthly({m,previous}:{m:Month;previous:Month}) {
  const [day,setDay]=useState(0)
  const [fixed,setFixed]=useState(false)
  const rows=[...(fixed?m.fixed:m.variable)].sort((a,b)=>b.amount-a.amount)
  const total=sum(rows.map(r=>r.amount))
  const budget=sum(m.variable.map(r=>Math.max(0,r.budget??0)))
  const colors=['#06866d','#357bc6','#ee9858','#9676cd','#cd5263','#43b8b6']
  let angle=0
  const stops=rows.map((r,i)=>{
    const start=angle
    angle+=r.amount/(total||1)*360
    return colors[i%colors.length]+' '+start+'deg '+angle+'deg'
  })
  return <>
    <Overview months={[m]} previous={previous}/>
    <section><Breakdown m={m}/></section>
    <section><h2>日別支出 · 変動費</h2>
      <Line values={m.daily} unit="日" select={setDay}/>
      <p className="mt-3">{day+1}日 {yen(m.daily[day])}</p>
      {m.variable.filter(r=>r.daily[day]).map(r=><p key={r.name}>{r.name} {yen(r.daily[day])}</p>)}
    </section>
    <section><h2>累積支出 · 変動費</h2>
      <Line values={cumulative(m.daily)} target={budget?Array.from({length:m.length},(_,i)=>budget*(i+1)/m.length):[]} unit="日"/>
      <p>{budget?'破線は現在の予算との比較（設定済み分のみ）':'予算線なし'}</p>
    </section>
    <section><h2>支出の内訳</h2>
      <button onClick={()=>setFixed(!fixed)} className="text-emerald-800 mb-3">{fixed?'固定費 → 変動費に切替':'変動費 → 固定費に切替'}</button>
      {total>0&&rows.every(r=>r.amount>=0)&&<div className="mx-auto rounded-full p-5 size-40 mb-4" style={{background:'conic-gradient('+stops.join(',')+')'}}>
        <div className="bg-white rounded-full h-full grid place-items-center">{yen(total)}</div></div>}
      {rows.map((r,i)=><p key={r.name}><span style={{color:colors[i%colors.length]}}>● </span>{r.name} {yen(r.amount)} {rate(r.amount,total)} {r.estimated?'※予算使用':''}</p>)}
    </section>
    <section><h2>変動費の予算消化率</h2>
      {m.variable.map(r=><div className="mb-4" key={r.name}>
        <p>{r.name} {yen(r.amount)} / {r.budget===undefined?'未設定':yen(r.budget)} {rate(r.amount,r.budget??0)}</p>
        {r.budget!==undefined&&<>
          <progress className="w-full accent-emerald-600" value={r.budget>0?Math.max(0,r.amount/r.budget):0}/>
          {r.amount>r.budget?<b className="text-red-700">{yen(r.amount-r.budget)}超過</b>:'残り '+yen(r.budget-r.amount)}
        </>}
      </div>)}
    </section>
  </>
}
