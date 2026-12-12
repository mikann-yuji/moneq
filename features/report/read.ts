import { collection, getDocsFromServer, query, where } from 'firebase/firestore'
import { auth, firestore } from '@/lib/firebase'
import { CollectionNames as C, CollectionMap } from '@/localDB/type'
import { transformers } from '@/localDB/transformer'
import { useLocalDBStore } from '@/localDB/store'
import type { Data } from './calculations'

export async function readReport(uid:string, key:CryptoKey, year:number, today: Date, remoteOnly=false) {
  const from = new Date(year-1,11,1)
  const until = new Date(Math.min(+new Date(year+1,0,1),
    +new Date(today.getFullYear(),today.getMonth(),today.getDate()+1)))
  let pending = false
  let budgetError = false
  async function read<K extends C>(name:K, dated=false): Promise<CollectionMap[K][]> {
    const bounds = dated ? [where('Date','>=',from),where('Date','<',until)] : []
    const result = await getDocsFromServer(query(collection(firestore,name),where('UserId','==',uid),...bounds))
    const rows = await Promise.all(result.docs.map(doc=>transformers[name].decrypt(doc,key)))
    if(auth.currentUser?.uid !== uid) throw new Error('利用者が変更されました')
    if(remoteOnly) return rows
    const map = new Map<string,CollectionMap[K]>()
    rows.forEach(row=>map.set(row.id,row))
    // The session store is cleared on logout. Never import unscoped IndexedDB rows.
    const ordered: CollectionMap[K][] = []
    for(const row of useLocalDBStore.getState().collections[name] as CollectionMap[K][]) {
      if('Date' in row && (row.Date < from || row.Date >= until)) continue
      if(!row.Synced) {
        pending = true
        ordered.push(row)
      } else {
        const remote = map.get(row.id)
        if(remote) ordered.push(remote)
      }
      map.delete(row.id)
    }
    return ordered.concat(Array.from(map.values()))
  }
  const names = (rows:{PlainText:{OrderNo:number;Category:string}[]}[]) =>
    [...(rows[0]?.PlainText ?? [])].sort((a,b)=>a.OrderNo-b.OrderNo).map(r=>r.Category)
  const [variable,fixed,income,vc,fc,ic] = await Promise.all([
    read(C.Expenses,true),read(C.FixedCosts,true),read(C.Incomes,true),
    read(C.ExpenseCategory),read(C.FixedCostCategory),read(C.IncomeCategory)])
  const [vb,fb,ib] = await Promise.all([read(C.ExpenseBudgets),read(C.FixedCostBudgets),read(C.IncomeBudgets)])
    .catch(()=>{budgetError=true; return [[],[],[]] as const})
  const data:Data = {
    variable:{names:names(vc),records:variable,budgets:[...vb]},
    fixed:{names:names(fc),records:fixed,budgets:[...fb]},
    income:{names:names(ic),records:income,budgets:[...ib]}
  }
  return {data,pending,budgetError}
}
