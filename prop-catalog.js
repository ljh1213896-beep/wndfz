import {referenceProps} from './reference-props.js';
import {createPropRenderer, propViews} from './prop-views.js';

const catalog=document.querySelector('#catalog');
const status=document.querySelector('#catalog-status');
const canvas=document.createElement('canvas');

async function drawCatalog() {
  const viewer=createPropRenderer(canvas);
  try {
    for(const [id,info] of Object.entries(referenceProps)) {
      const row=document.createElement('article');
      const title=document.createElement('h2');
      title.textContent=info.label;
      const dimensions=document.createElement('p');
      const {size,ready}=viewer.show(id);
      await ready;
      dimensions.textContent=size.toArray().map(value=>(value*100).toFixed(1)).join(' × ')+' cm';
      const views=document.createElement('div');
      views.className='views';
      for(const [view,{label}] of Object.entries(propViews)) {
        const figure=document.createElement('figure'), caption=document.createElement('figcaption');
        const image=document.createElement('canvas');
        image.width=256;image.height=216;
        image.setAttribute('role','img');
        image.setAttribute('aria-label',info.label+' '+label);
        viewer.render(view,image.width,image.height);
        image.getContext('2d').drawImage(canvas,0,0);
        caption.textContent=label;
        figure.append(image,caption);
        views.append(figure);
      }
      row.append(title,dimensions,views);
      catalog.append(row);
    }
  } finally {
    viewer.dispose();
  }
}
drawCatalog().catch(error=>{
  status.textContent='三视图暂时无法显示。';
  console.error(error);
});

