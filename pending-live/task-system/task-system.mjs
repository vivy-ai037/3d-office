// Offline task-system MVP core. No Live integration, no persistence adapter yet.
export const STATUSES=["backlog","triaged","assigned","in_progress","blocked","review","done","cancelled","reopened"];
const NEXT={backlog:["triaged","cancelled"],triaged:["assigned","cancelled"],assigned:["in_progress","blocked","cancelled"],in_progress:["blocked","review","cancelled"],blocked:["assigned","in_progress","cancelled"],review:["done","in_progress","blocked","cancelled"],done:["reopened"],cancelled:["reopened"],reopened:["triaged","assigned","cancelled"]};
export class TaskSystem{
 constructor({teams={},wipLimit=3,now=()=>new Date().toISOString()}={}){this.teams=teams;this.wipLimit=wipLimit;this.now=now;this.tasks=new Map();this.events=[];this.seq=0}
 create(input){const req=["title","source","objective","deliverable","acceptanceCriteria","team"];for(const k of req)if(!input?.[k]||(Array.isArray(input[k])&&!input[k].length))throw new Error(`missing ${k}`);
  const task={id:`task-${++this.seq}`,status:"backlog",priority:input.priority??"normal",ownerId:null,contributors:input.contributors??[],dependencies:input.dependencies??[],evidence:[],reviewerId:null,createdAt:this.now(),updatedAt:this.now(),...input};this.tasks.set(task.id,task);this.log(task,"created",input.createdBy??"system");return task}
 assign(id,ownerId,actor){const t=this.get(id);const active=[...this.tasks.values()].filter(x=>x.team===t.team&&["assigned","in_progress","blocked","review"].includes(x.status)&&x.id!==id).length;if(active>=this.wipLimit)throw new Error(`WIP limit reached for ${t.team}`);t.ownerId=ownerId;return this.transition(id,"assigned",actor)}
 transition(id,status,actor,reason=""){const t=this.get(id);if(!NEXT[t.status].includes(status))throw new Error(`invalid transition ${t.status} -> ${status}`);
  if(status==="in_progress"&&t.dependencies.some(d=>this.get(d).status!=="done"))throw new Error("dependencies not done");
  if(status==="blocked"&&!reason)throw new Error("blocked requires reason/blocker");
  if(status==="done"){if(!t.evidence.length)throw new Error("done requires evidence");if(!t.reviewerId||t.reviewerId===t.ownerId)throw new Error("done requires independent reviewer")}
  t.status=status;t.updatedAt=this.now();if(status==="blocked")t.blocker=reason;this.log(t,`status:${status}`,actor,reason);return t}
 addEvidence(id,evidence,actor){const t=this.get(id);if(!evidence?.url&&!evidence?.file&&!evidence?.artifactId)throw new Error("evidence requires url/file/artifactId");t.evidence.push({...evidence,addedBy:actor,addedAt:this.now()});this.log(t,"evidence",actor);return t}
 review(id,reviewerId,approved,actor=reviewerId){const t=this.get(id);if(t.status!=="review")throw new Error("task not in review");t.reviewerId=reviewerId;return this.transition(id,approved?"done":"in_progress",actor,approved?"approved":"changes requested")}
 stale(thresholdMs,at=Date.now()){return[...this.tasks.values()].filter(t=>!["done","cancelled"].includes(t.status)&&at-Date.parse(t.updatedAt)>thresholdMs)}
 characterState(task){return{assigned:"own_workstation",in_progress:"seated_working",blocked:"task_board_or_blocker_team",review:"meeting_room",done:"handoff_then_rest",backlog:"routine",triaged:"routine",cancelled:"routine",reopened:"own_workstation"}[task.status]}
 get(id){const t=this.tasks.get(id);if(!t)throw new Error(`unknown task ${id}`);return t}
 log(task,type,actor,reason=""){this.events.push({taskId:task.id,type,actor,reason,at:this.now()})}
}
