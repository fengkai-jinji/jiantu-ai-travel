import {useState} from 'react';
import {CHECKLIST,loadTask} from './tripTask';
import './journey.css';
export default function ContinueTrip(){
  const [task]=useState(loadTask);
  if(!task||(!task.origin&&!task.destination&&!task.needs))return null;
  return <section className="task-summary home-continue" aria-label="继续上次出行准备"><div><p className="eyebrow">继续上次准备</p><h2>{task.origin?.name||'待确认出发地'} → {task.destination?.name||'待确认目的地'}</h2><p>{task.result?`保留 ${task.result.routes.length} 个历史方案，${task.checked.length} / ${CHECKLIST.length} 项清单已勾选。出发前请重新查询。`:'已保留地点与偏好，可以继续确认路线。'}</p></div><a className="button" href="#trip">继续准备 ↗</a></section>;
}
