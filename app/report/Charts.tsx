import type { Month } from '@/features/report/calculations'
import { useState } from 'react'

export const yen = (n:number) => n.toLocaleString('ja-JP')+'円'
export const signed = (n:number) => (n>0?'+':'')+yen(n)
export const rate = (n:number,d:number) => d>0 ? (100*n/d).toFixed(1)+'%' : '—'
const green='#07866d', coral='#e66a58', blue='#3970ce', purple='#8763bd'

export function Bars({months,selected,select}:{months:Month[];selected:number;select:(n:number)=>void}) {
  const [mode,setMode] = useState(0)
  const values = months.flatMap(m=>mode===1?[m.balance]:mode===0?[m.earned,m.spent]:[m.spent,m.fixedTotal])
  const high = Math.max(0,...values), low = Math.min(0,...values)
  const scale = 100/(high-low || 1)
  const zero = high===low?100:high*scale
  const bar = (a:number,b:number,color:string,left='16%',width='68%') =>
    <span className="absolute rounded-sm" style={{background:color,left,width,top:(zero-Math.max(a,b)*scale)+'%',height:Math.abs(a-b)*scale+'%'}}/>
  return <>
    <div className="flex rounded-xl bg-slate-100 p-1 text-xs">
      {['収入・支出','収支','支出内訳'].map((s,i)=><button key={s} aria-pressed={mode===i}
        className="flex-1 rounded-lg py-2 aria-pressed:bg-white aria-pressed:shadow-sm" onClick={()=>setMode(i)}>{s}</button>)}
    </div>
    <div className="flex justify-center gap-4 my-4 text-xs">
      {(mode===0?['収入','支出']:mode===1?['黒字','赤字']:['固定費','変動費']).map((s,i)=>
        <span key={s}><b style={{color:(mode===2?[purple,blue]:[green,coral])[i]}}>● </b>{s}</span>)}
    </div>
    <small>{yen(high)}</small>
    <div className="relative flex h-48 mb-8 border-y border-slate-100">
      <div className="absolute w-full border-t border-slate-300" style={{top:zero+'%'}}/>
      {months.map(m=><button key={m.number} disabled={!m.active} onClick={()=>select(m.number)}
        aria-label={m.number+'月 '+signed(m.balance)+(m.estimated?' 予算使用':'')}
        aria-pressed={m.number===selected} className="relative flex-1 hover:bg-slate-50 aria-pressed:bg-emerald-50 disabled:text-gray-400">
        {mode===0?<>{bar(0,m.earned,green,'8%','39%')}{bar(0,m.spent,coral,'53%','39%')}</>:
        mode===1?bar(0,m.balance,m.balance<0?coral:green):<>{bar(0,m.fixedTotal,purple)}{bar(m.fixedTotal,m.spent,blue)}</>}
        <span className="absolute top-full left-0 w-full text-[11px] mt-1">{m.number}{m.estimated?'※':''}</span>
      </button>)}
    </div>
    <small>{yen(low)} （月）</small>
  </>
}

export function Line({values,target=[],unit,select,gaps=[]}:{gaps?:boolean[];values:number[];target?:number[];unit:string;select?:(n:number)=>void}) {
  const hi=Math.max(0,...values,...target), lo=Math.min(0,...values,...target)
  const x=(i:number)=>10+300*i/Math.max(1,values.length-1,target.length-1)
  const y=(n:number)=>8+110*(hi-n)/(hi-lo||1)
  const points=(list:number[])=>list.map((n,i)=>x(i)+','+y(n)).join(' ')
  return <div className="text-xs text-slate-500">
    {yen(hi)}
    <div className="relative">
      <svg viewBox="0 0 320 128" width="100%" aria-label="推移">
        <path d={'M10 '+y(0)+'H310'} stroke="#cbd5e1"/>
        <polyline points={points(target)} stroke="#64748b" strokeDasharray="4 4" fill="none"/>
        <path d={values.map((v,i)=>gaps[i]?"":(i&&!gaps[i-1]?"L":"M")+x(i)+" "+y(v)).join(" ")} stroke={blue} strokeWidth="2" fill="none"/>
        {values.map((n,i)=>!gaps[i]&&<circle key={i} cx={x(i)} cy={y(n)} r="2.4" fill={blue}><title>{i+1+unit+' '+yen(n)}</title></circle>)}
      </svg>
      {select && <div className="absolute inset-0 flex">{values.map((n,i)=><button key={i} disabled={gaps[i]} className="flex-1 hover:bg-blue-100/30" onClick={()=>select(i)} aria-label={i+1+unit+yen(n)}/>)}</div>}
    </div>
    <div className="flex justify-between"><span>1{unit}</span><span>{yen(lo)} 〜 {yen(hi)}</span><span>{Math.max(values.length,target.length)}{unit}</span></div>
  </div>
}
