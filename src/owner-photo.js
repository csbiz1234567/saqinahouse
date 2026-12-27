// WebKit can silently return PNG for a WebP request. Check the encoder before
// drawing. Keep the original proportions and reduce large phone photos locally.
export async function productPhoto(file){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=1
 const webp=canvas.toDataURL('image/webp').startsWith('data:image/webp;')
 const type=webp?'image/webp':'image/jpeg'
 const ctx=canvas.getContext('2d')
 let img
 try{
  img=await createImageBitmap(file)
  for(const edge of [1000,800,600,400]){
   const scale=Math.min(1,edge/Math.max(img.width,img.height))
   canvas.width=Math.max(1,Math.round(img.width*scale))
   canvas.height=Math.max(1,Math.round(img.height*scale))
   if(!webp){
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
   }
   ctx.drawImage(img,0,0,canvas.width,canvas.height)
   for(const quality of [.84,.72]){
    const url=canvas.toDataURL(type,quality)
    if(url.startsWith('data:'+type+';base64,')&&url.length<=210000)return url
   }
  }
 }catch{
  throw Error('Choose a smaller, valid image.')
 }finally{img?.close()}
 throw Error('Please choose a smaller photo.')
}
