export const eventKey=l=>l.eventId||l.id;
export function groupEvents(listings){const seen=new Set();return listings.filter(l=>{const id=eventKey(l);if(seen.has(id))return false;seen.add(id);return true})}
export function prepareTicketListings(state){
  for(const [i,l] of state.listings.entries()){
    if(!l.own){l.admissionType??='Reserved seats';l.seatNumbers??=Array.from({length:l.quantity},(_,n)=>String(9+i*4+n));l.together??=true;l.restrictionType??='No restrictions declared';l.restrictions??='';}
  }
}
export function validateTicketDetails({admissionType,section,row,seatNumbers,quantity,together,restrictionType,restrictions}){
  if(!Number.isInteger(quantity)||quantity<1||quantity>10)throw new Error('Enter a ticket quantity from 1 to 10.');
  if(!String(section||'').trim())throw new Error('Enter the section or general admission area.');
  if(!['Reserved seats','General admission'].includes(admissionType))throw new Error('Choose the ticket seating type.');
  const seats=String(seatNumbers||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(admissionType==='Reserved seats'){
    if(!String(row||'').trim())throw new Error('Enter the row.');
    if(seats.length!==quantity)throw new Error(`Enter exactly ${quantity} seat number${quantity===1?'':'s'}, separated by commas.`);
    if(seats.some(s=>!/^[A-Za-z0-9]{1,12}$/.test(s)))throw new Error('Enter each seat separately, such as 12, 13. Seat labels may contain letters or numbers.');
    if(new Set(seats.map(s=>s.toUpperCase())).size!==seats.length)throw new Error('Each seat number must be different.');
    if(typeof together!=='boolean')throw new Error('State whether the seats are together.');
  }
  if(!['No restrictions declared','Obstructed or partial view','Restricted entry','Other restrictions'].includes(restrictionType))throw new Error('Choose a restrictions disclosure.');
  if(restrictionType!=='No restrictions declared'&&!String(restrictions||'').trim())throw new Error('Describe the restriction so buyers know before committing.');
  return {admissionType,section:String(section).trim(),row:admissionType==='General admission'?'Not assigned':String(row).trim(),seatNumbers:admissionType==='General admission'?[]:seats,together:admissionType==='General admission'?null:together,restrictionType,restrictions:String(restrictions||'').trim()};
}
export const seatNumberLabel=l=>l.admissionType==='General admission'?'Not assigned':l.seatNumbers?.length?l.seatNumbers.join(', '):'Not provided';
export const adjacencyLabel=l=>l.admissionType==='General admission'?'Unassigned places':l.together===true?'Seats together':l.together===false?'Seats not together':'Togetherness not provided';
export async function readSellerPhoto(file){
  if(!file)return null;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw new Error('Choose a JPG, PNG or WebP photo under 10 MB.');
  let image;try{image=await createImageBitmap(file);if(image.width*image.height>24000000)throw new Error('Use a photo no larger than 24 megapixels.');const ratio=Math.min(1,1000/image.width,1000/image.height),canvas=document.createElement('canvas');canvas.width=Math.round(image.width*ratio);canvas.height=Math.round(image.height*ratio);canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);const photo=canvas.toDataURL('image/jpeg',.75);if(photo.length>600000)throw new Error('This photo is too large to save in the preview. Choose a smaller image.');return photo}finally{image?.close()}
}
