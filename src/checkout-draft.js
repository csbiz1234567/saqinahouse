// PostgreSQL owns the cart. This tab keeps only writes that still need acknowledgement.
export function checkoutDraft(request){
  const pendingKey='saqina-unsent-checkout';
  const writer=crypto.randomUUID();
  let revision=0, queue=Promise.resolve(), latest=0;
  let fields={method:'Delivery',destination:'',path:'member'};
  async function write(contents){
    revision=(await request('draft-save',{revision,writer,contents})).revision;
  }
  return {
    get fields(){return fields},
    async load(legacyBag){
      const server=await request('draft-read',{});
      revision=server.revision;
      let contents=server.contents;
      const pending=JSON.parse(sessionStorage.getItem(pendingKey)||'null');
      if(pending){
        // Recover typing interrupted by reload, unless another tab superseded this edit.
        if(revision===pending.revision||server.writer===pending.writer){
          await write(pending.contents);
          contents=pending.contents;
        }
        sessionStorage.removeItem(pendingKey);
      }
      if(contents){
        const {bag,...saved}=contents;
        fields=saved;
        return bag;
      }
      await this.save(legacyBag);
      return legacyBag;
    },
    save(bag,changes={}){
      fields={...fields,...changes};
      const contents={...fields,bag:Object.fromEntries(Object.entries(bag).filter(([,qty])=>qty>0))};
      const sequence=++latest;
      sessionStorage.setItem(pendingKey,JSON.stringify({revision,writer,contents}));
      queue=queue.catch(()=>{}).then(async()=>{
        if(sequence!==latest)return;
        await write(contents);
        if(sequence===latest)sessionStorage.removeItem(pendingKey);
      });
      return queue;
    }
  };
}
