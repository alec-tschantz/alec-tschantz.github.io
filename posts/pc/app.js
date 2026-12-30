import {decode,network} from './network.js?v=14'

const $=id=>document.getElementById(id)
const graph=$('chart')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const canvas=$('net')
const g=canvas.getContext('2d')
const next=document.createElement('canvas')
next.width=canvas.width
next.height=canvas.height
const n=next.getContext('2d')
g.scale(2,2)
n.scale(2,2)

async function recording() {
  const response=await fetch('./inference.bin')
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
  return decode(await new Response(stream).arrayBuffer())
}
const [samples,curve]=await Promise.all([recording(),fetch('./curve.json').then(r=>r.json())])
const slate='#365970',rust='#b34d27'
const end=curve.length-1
const percent=v=>(100*v).toFixed(2)+'%'
const mix=(a,b,t)=>a+(b-a)*t
let width,raf,last=0,index=0,time=0,shown=-1,buffered=-1
const x=i=>38+(width-53)*i/end
const y=v=>141+30*Math.log(1-v)

function axes() {
  width=Math.max(280,Math.round(graph.clientWidth))
  const label=(a,b,str,align='middle')=>`<text x="${a}" y="${b}" text-anchor="${align}">${str}</text>`
  let s=''
  for(const value of [.1,.5,.8,.9,.95,.98]) {
    const h=y(value)
    s+=label(30,h+3,Math.round(value*100)+'%','end')
    s+=`<path d="M38 ${h}H${width-15}" stroke="#887b6c" opacity=".18" stroke-width=".75"/>`
  }
  for(let i=0;i<=10;i++) if(width>440||i%2===0) s+=label(x(i*25),162,i)
  s+=label(width/2+9,182,'epoch')
  let lines=''
  for(const [j,c] of [[2,slate],[1,rust]]) {
    const points=curve.map((row,i)=>x(i)+','+y(row[j])).join(' ')
    lines+=`<polyline points="${points}" stroke="${c}" fill="none" stroke-width="1.55" stroke-linejoin="round"/>`
  }
  graph.innerHTML=`<svg viewBox="0 0 ${width} 190" font-size="11" fill="#776f66" aria-hidden="true">
    ${s}
    <defs><clipPath id="elapsed"><rect id="reveal" height="150"/></clipPath></defs>
    <g opacity=".55">${lines}</g><g clip-path="url(#elapsed)">${lines}</g>
    <g id="marker">
      <path d="M0 12V145" stroke="#968778" stroke-width=".75" stroke-dasharray="2 3"/>
      <circle id="bpoint" r="3.2" fill="${slate}"/>
      <circle id="ppoint" r="3.2" fill="${rust}"/>
    </g></svg>`
  shown=buffered=-1
  render()
}

function render() {
  const small=width<500
  const t=Math.min(1,time/.87)
  network(g,samples[index],16*t,small)
  if(time>.87 && !reduced.matches) {
    if (buffered!==index) {
      network(n,samples[(index+1)%samples.length],0,small)
      buffered=index
    }
    const a=(time-.87)/.13
    g.globalAlpha=a*a*(3-2*a)
    g.drawImage(next,0,0,1000,360)
    g.globalAlpha=1
  }
  const [step,pc,bp]=curve[index]
  const after=curve[Math.min(end,index+1)]
  const pos=x(Math.min(end,index+time))
  $('marker').setAttribute('transform',`translate(${pos},0)`)
  $('reveal').setAttribute('width',pos)
  $('ppoint').setAttribute('cy',mix(y(pc),y(after[1]),time))
  $('bpoint').setAttribute('cy',mix(y(bp),y(after[2]),time))
  if(shown===index) return
  shown=index
  $('pc').textContent=percent(pc)
  $('bp').textContent=percent(bp)
  graph.setAttribute('aria-label',`Validation accuracy after ${step} training steps. Predictive coding ${percent(pc)}, backpropagation ${percent(bp)}. The vertical axis uses logarithmic spacing in error rate.`)
}

function tick(now) {
  if(last) time+=Math.min(now-last,64)/940
  last=now
  if(time>=1) {
    index=(index+1)%samples.length
    time-=1
  }
  render()
  raf=requestAnimationFrame(tick)
}
function play() {
  cancelAnimationFrame(raf)
  last=0
  if(reduced.matches) {
    index=end
    time=.87
    render()
  } else if(!document.hidden) raf=requestAnimationFrame(tick)
}
axes()
play()
document.addEventListener('visibilitychange',play)
reduced.addEventListener('change',play)
window.addEventListener('resize',axes)
