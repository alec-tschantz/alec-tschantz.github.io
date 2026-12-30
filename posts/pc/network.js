const ink='#25465c', dim='#837d74', paper='#f4f0e8'
const mix=(a,b,t)=>a+(b-a)*t
const ramp=(start,end)=>Array.from({length:256},(_,i)=>
  'rgb('+start.map((v,k)=>Math.round(mix(v,end[k],i/255))).join(',')+')')
const blue=ramp([230,230,220],[14,46,68])
const cold=ramp([144,167,174],[37,76,99])
const clay=ramp([223,169,124],[183,61,13])
const flame=ramp([252,228,187],[228,90,31])
const sides=ramp([121,142,151],[18,49,67])

export function decode(buffer) {
  const bytes=new Uint8Array(buffer), size=9656
  if(bytes.length!==251*size) throw Error('Incomplete inference recording')
  return Array.from({length:251},(_,n)=>{
    const start=n*size
    const image=bytes.subarray(start,start+784)
    const change=bytes.subarray(start+784,start+8976)
    for(let k=512;k<change.length;k++) change[k]+=change[k-512]
    const output=new Float32Array(buffer,start+8976,170)
    const rows=Float32Array.from({length:28},(_,r)=>{
      const pixels=image.subarray(28*r,28*(r+1))
      return pixels.reduce((a,b)=>a+b)/(255*28)
    })
    return {image,change,output,rows}
  })
}

function label(g,x,y,s,c=dim,size=16) {
  g.font=`400 ${size}px "Fira Code",Menlo,monospace`
  g.textAlign='center'
  g.fillStyle=c
  g.fillText(s,x,y)
}

function dot(g,x,y,r,c) {
  g.fillStyle=c
  g.beginPath()
  g.arc(x,y,r,0,Math.PI*2)
  g.fill()
}

function wire(g,x,y,u,v,a) {
  const d=(u-x)*.49
  g.globalAlpha=a
  g.beginPath()
  g.moveTo(x,y)
  g.bezierCurveTo(x+d,y,u-d,v,u,v)
  g.stroke()
}

function plane(g,x,y,w,h) {
  g.save()
  g.transform(1,-.34,0,1,x,y)
  g.fillStyle=ink
  g.beginPath()
  g.moveTo(-7,-6)
  g.lineTo(w-7,-6)
  g.lineTo(w,0)
  g.lineTo(w,h)
  g.lineTo(0,h)
  g.lineTo(-7,h-6)
  g.fill()
  g.fillStyle=paper
  g.fillRect(0,0,w,h)
  g.lineWidth=1.3
  g.strokeStyle=ink
  g.strokeRect(0,0,w,h)
}

function digit(g,image) {
  plane(g,15,111,182,189)
  for(let i=0;i<784;i++) {
    g.fillStyle=blue[image[i]]
    g.fillRect(i%28*6.5+.16,(i/28|0)*6.75+.16,6.18,6.43)
  }
  g.restore()
}

const positions=[275,402,591,718]

function layer(g,x,activity,n) {
  plane(g,x,55,82,256)
  for(let i=0;i<128;i++){
    const a=1+(i%8)*10,b=1+(i>>3)*15.875
    const v=activity[n*128+i]
    const amount=v/255
    const u=Math.min(255,Math.round(365*amount))
    g.fillStyle='#d8deda'
    g.fillRect(a+.42,b+.45,9.12,15)
    const w=3.2+amount*5.55,h=5.3+amount*8.3
    const left=a+5-w*.5,top=b+8-h*.5
    const dx=3*amount,dy=3*amount
    g.fillStyle=sides[u]
    g.fillRect(left,top,w,h)
    g.fillRect(left+dx*.5,top+dy*.5,w,h)
    g.fillStyle=cold[u]
    g.fillRect(left+dx,top+dy,w,h)
    if(v>149){
      const q=Math.min(255,Math.round((v-149)*2.55))
      g.fillStyle=clay[q]
      g.fillRect(left+dx,top+dy,w,h*q/255)
      g.fillStyle=flame[q]
      g.fillRect(left+dx,top+dy,w,1.05)
    }
  }
  g.restore()
}

const activity=new Uint8Array(512)
const magnitude=new Float32Array(64)
const prob=new Float32Array(10)
function sample(d,frame) {
  const t=Math.min(frame,15), j=Math.min(14,t|0)
  magnitude.fill(0)
  for(let i=0;i<512;i++){
    const k=512*j+i
    activity[i]=Math.round(mix(d.change[k],d.change[k+512],t-j))
    magnitude[i>>3]+=activity[i]/2040
  }
  const p=Math.min(15,frame|0)
  for(let i=0;i<10;i++) prob[i]=mix(d.output[10*p+i],d.output[10*(p+1)+i],frame-p)
}

export function network(g,d,frame,compact=false) {
  sample(d,frame)
  g.clearRect(0,0,1000,360)
  g.strokeStyle=ink
  g.lineWidth=.9
  for(let i=0;i<16;i++) {
    for(let j=0;j<28;j++)
      wire(g,193,49+j*6.75,276,58+i*15.875,.032+.25*d.rows[j])
    for(let j=0;j<16;j++)
      wire(g,479,36+j*15.875,591,58+i*15.875,.053+.19*magnitude[16+j])
    for(let j=0;j<10;j++)
      wire(g,797,36+i*15.875,886,35+28*j,.045+.21*prob[j]+.08*magnitude[48+i])
    for(const x of [354,670])
      wire(g,x,36+i*15.875,x+52,58+i*15.875,.51)
  }
  g.globalAlpha=1
  digit(g,d.image)
  positions.forEach((x,n)=>layer(g,x,activity,n))
  for(let i=0;i<10;i++) {
    const y=35+i*28,p=prob[i]
    dot(g,886,y,2.7+3.4*Math.sqrt(p),ink)
    label(g,908,y+6,i,ink,compact?23:18)
    g.fillStyle='#dcdad1'
    g.fillRect(926,y-2,66,4)
    g.fillStyle=ink
    g.fillRect(926,y-2,66*p,4)
  }
  const labels=['input','linear','relu','linear','relu','output']
  ;[106,316,443,632,759,937].forEach((x,i)=>label(g,x,348,labels[i],dim,compact?23:16))
}
