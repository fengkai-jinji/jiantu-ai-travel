import type {Route} from './tripTypes.ts';

export function routeDecisionFacts(routes:Route[],selected:Route,ranking:string):string[]{
  const facts:string[]=[];
  const primary=['步行距离','换乘次数','耗时'].filter(term=>ranking.includes(term)).sort((a,b)=>ranking.indexOf(a)-ranking.indexOf(b))[0];
  if(ranking.includes('优先地铁'))facts.push(selected.mode.includes('地铁')?'本方案含地铁，符合“优先地铁”偏好':'本方案不含地铁');

  if(primary==='步行距离'){
    const known=routes.map(route=>route.walkingDistance).filter((value):value is number=>value!==null);
    if(selected.walkingDistance===null)facts.push('本方案未提供步行距离，无法比较');
    else if(known.length<2)facts.push('同批没有其他已知步行距离的方案');
    else{
      const difference=selected.walkingDistance-Math.min(...known);
      facts.push(difference===0?'在已知步行距离的方案中，本方案步行最少':`比同批已知最短步行方案多 ${difference} 米`);
    }
  }else if(primary==='换乘次数'){
    if(routes.length<2)facts.push('当前只有一条可比较方案');
    else{
      const difference=selected.transfers-Math.min(...routes.map(route=>route.transfers));
      facts.push(difference===0?'在同批方案中，本方案换乘最少':`比同批最少换乘方案多 ${difference} 次`);
    }
  }else if(primary==='耗时'){
    const known=routes.map(route=>route.duration).filter((value):value is number=>value!==null);
    if(selected.duration===null)facts.push('本方案未提供预计耗时，无法比较');
    else if(known.length<2)facts.push('同批没有其他已知耗时的方案');
    else{
      const difference=selected.duration-Math.min(...known);
      facts.push(difference===0?'在已知耗时的方案中，本方案预计耗时最短':`比同批已知最快方案多约 ${Math.ceil(difference/60)} 分钟`);
    }
  }else facts.push('排序依据未提供，请核对各方案数据');
  return facts;
}
