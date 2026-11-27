import {pilotRoute} from './pilotRouteData.ts';
import type {Place} from './tripTypes';
export {pilotRoute};
const rad=(v:number)=>v*Math.PI/180;
export const pilotDistance=Math.round(pilotRoute.points.slice(1).reduce((sum,p,i)=>{
  const a=pilotRoute.points[i];const h=Math.sin(rad(p[0]-a[0])/2)**2+Math.cos(rad(a[0]))*Math.cos(rad(p[0]))*Math.sin(rad(p[1]-a[1])/2)**2;
  return sum+6371000*2*Math.asin(Math.sqrt(Math.min(1,h)));
},0));
const latitudes=pilotRoute.points.map(p=>p[0]),longitudes=pilotRoute.points.map(p=>p[1]);
const center=rad((Math.min(...latitudes)+Math.max(...latitudes))/2);
const xs=longitudes.map(x=>x*Math.cos(center)),ys=latitudes;
const minX=Math.min(...xs),maxY=Math.max(...ys);
const scale=Math.min(520/(Math.max(...xs)-minX||1),260/(maxY-Math.min(...ys)||1));
const padX=(600-(Math.max(...xs)-minX)*scale)/2,padY=(340-(maxY-Math.min(...ys))*scale)/2;
export const trackPoints=pilotRoute.points.map((_,i)=>[padX+(xs[i]-minX)*scale,padY+(maxY-ys[i])*scale]);
export const trackPath=trackPoints.map(p=>p.map(n=>n.toFixed(2)).join(',')).join(' ');
export const pilotPlaces:readonly [Place,Place]=[
  {id:'pilot-start',name:pilotRoute.originName,address:'实采轨迹起点（GCJ-02），请核对现场入口',location:[...pilotRoute.points[0]].reverse().join(',')},
  {id:'pilot-end',name:pilotRoute.destinationName,address:'实采轨迹终点（GCJ-02），请核对现场入口',location:[...pilotRoute.points.at(-1)!].reverse().join(',')},
];
