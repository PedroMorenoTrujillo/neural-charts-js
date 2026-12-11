import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium,firefox,webkit} from 'playwright';

const {outputFiles:[bundle]}=await build({
  stdin:{contents:"export {createChart} from './dist/index.js';",resolveDir:process.cwd()},
  bundle:true,write:false,platform:'browser',format:'iife',globalName:'Neural',
});
function pdfImages(pdf){
  const structure=pdf.toString('latin1');
  const pages=Number(/\/Type \/Pages \/Count (\d+)/.exec(structure)?.[1]);
  const images=[];
  for(const entry of structure.matchAll(/\/Subtype \/Image [^\n]+\/Length (\d+) >>\nstream\n/g)){
    const start=entry.index+entry[0].length;
    images.push(pdf.subarray(start,start+Number(entry[1])).toString('base64'));
  }
  assert.equal(pages,images.length);
  return images;
}
for(const [engine,browserType] of Object.entries({chromium,firefox,webkit})){
  const browser=await browserType.launch();
  try{
    const page=await browser.newPage({viewport:{width:850,height:800}});
    await page.setContent('<main id="chart"></main>');
    await page.addScriptTag({content:bundle.text});
    const result=await page.evaluate(async()=>{
      const count=51;
      const tasks=Array.from({length:count},(_,i)=>({id:'task-'+i,label:'Task '+i,start:10,end:85}));
      const created=Neural.createChart(document.querySelector('main'),{
        type:'gantt',tasks,axes:{x:{type:'linear',domain:[0,100]}},
      },{
        height:320,viewport:{axes:'x'},gantt:{
          taskStyles:[{taskId:'task-50',color:'#f04023'}],
          columns:[{field:'label',heading:'Task',width:100}],
        },
      },{instanceId:'full-schedule'});
      if(created.status!=='ok')throw new Error(JSON.stringify(created.diagnostic));
      const chart=created.value;
      const initial=chart.getFrame().ganttRows;
      const options={scope:'schedule',width:840,height:305,pixelRatio:1};
      const failure=await chart.exportPdf({...options,maxPages:1}).then(()=>null,error=>error.message);
      const controller=new AbortController();
      controller.abort();
      const aborted=await chart.exportPdf({...options,signal:controller.signal}).then(()=>null,error=>error.message);
      const pdf=await chart.exportPdf(options);
      chart.destroy();
      return {pdf:Array.from(new Uint8Array(await pdf.arrayBuffer())),initial,failure,aborted};
    });
    assert.ok(result.initial.count<51);
    assert.equal(result.failure,'PDF_PAGE_LIMIT');
    assert.equal(result.aborted,'EXPORT_ABORTED');
    const images=pdfImages(Buffer.from(result.pdf));
    assert.ok(images.length>2);
    const colors=await page.evaluate(async images=>{
      const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true});
      const counts=[];
      for(const src of images){
        const image=new Image();
        image.src='data:image/jpeg;base64,'+src;
        await image.decode();
        canvas.width=image.naturalWidth;
        canvas.height=image.naturalHeight;
        context.drawImage(image,0,0);
        const data=context.getImageData(0,0,canvas.width,canvas.height).data;
        let found=0;
        for(let i=0;i<data.length;i+=4){
          if(data[i]>205&&data[i+1]<100&&data[i+2]<85)found++;
        }
        counts.push(found);
      }
      return counts;
    },images);
    assert.ok(colors.slice(0,-1).every(count=>count<20),JSON.stringify(colors));
    assert.ok(colors.at(-1)>250,JSON.stringify(colors));
    console.log('PASS',engine,images.length+' pages, final task visible on the final page');
  }finally{
    await browser.close();
  }
}
