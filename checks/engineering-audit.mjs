// Run on the reconstructed example only. No user files or credentials required.
import {cafeCase} from './engineering-case.mjs'
import {ruleChecks,ruleAudit,pilotRules} from '../src/pakistan.js'
import {generate} from '../src/generator.js'
import {storeSystems} from '../src/services.js'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const m=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):cafeCase()
assert.equal(m.brief.projectId,'synthetic')
const summarize=project=>{
  const {version,revision,decisions,evaluated}=ruleAudit(project)
  const comparisons=decisions.filter(d=>['Applied','Failed'].includes(d.status))
  return {version,revision,evaluated,distinctComparisons:[...new Set(comparisons.map(d=>d.id))],
    counts:Object.fromEntries([...new Set(decisions.map(d=>d.status))].map(s=>[s,decisions.filter(d=>d.status===s).length])),
    comparisons,firstLevelEvidence:decisions.filter(d=>d.level==null||d.level===0)}
}
const before=m.floors.flatMap((_,i)=>ruleChecks(m,i)).filter(d=>d.id)
const snapshot={example:'Same synthetic 8-storey café. No confirmed local scope. Pre-change review function replayed on exactly the same geometry.',before:{revision:m.analysis.revision,enabledAtGeneration:0,reviewDefinitions:pilotRules.length,evaluated:before.length,comparisons:before},after:summarize(m)}
assert.equal(snapshot.before.evaluated,0)
assert.equal(snapshot.after.evaluated,0)
const b=structuredClone(m.brief)
Object.assign(b,{scopeConfirmed:true,scheme:'Synthetic only'})
Object.assign(b.technical,{'Land agency':'Example','Project date':'2026-01-01','Scope evidence':'Synthetic scope. No verification of this site.',Exceptions:'Reviewed · none applicable','Occupancy class':'Dining rooms and restaurants','Imposed kN/m²':4.78,'Floor load assumptions and sources':'Synthetic boundary test'})
const candidate=generate(m.plot,b)
const failed=summarize(candidate)
const flags=candidate.concepts.map(c=>({key:c.key,failures:c.flags.filter(v=>v.includes('BCP-1607.1-9'))}))
assert.ok(flags.every(c=>c.failures.length===m.floors.length))
const previous=structuredClone(candidate)
candidate.brief.technical['Imposed kN/m²']=4.79
storeSystems(candidate,previous)
const edited=summarize(candidate)
assert.equal(edited.counts.Applied,m.floors.length)
console.log(JSON.stringify({snapshot,thresholdTest:{scope:'Different test inputs. Single table check, no design load or compliance inferred.',failed,flags,edited}},null,2))

