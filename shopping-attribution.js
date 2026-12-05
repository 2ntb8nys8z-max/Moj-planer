'use strict';
const ShoppingAttribution=(()=>{
  // The shopping service currently reserves this nickname for the list owner.
  const ownerName='Robert';
  const clean=value=>typeof value==='string' ? value.trim().normalize('NFC') : '';
  const key=name=>name.normalize('NFKC').toUpperCase().toLowerCase();

  function buyerName(row,fallbackName=''){
    return row.done ? clean(row.by) || clean(row.buyer) || clean(fallbackName) : '';
  }

  function buyerIcon(){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
    svg.classList.add('shopping-buyer-cart');
    svg.style.cssText='display:inline-block;width:1.1em;height:1.1em;vertical-align:-.16em;margin-right:.25em';
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d','M2 3h3l3 13h11l3-10H6M8 16l-1 3h13M10 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2M19 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2M11 7l1 6m5-6-1 6M8 10h12');
    path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.4');
    path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);return svg;
  }

  function guestProducts(rows=[]){
    const products=[];
    for(const row of rows){
      const name=clean(row.authorName);
      const guest=row.authorRole==='guest' || !!row.guestKey || !!row.addedId || typeof row.canDelete==='boolean';
      if(row.authorRole==='owner' || (!guest && (!name || key(name)===key(ownerName))))continue;
      products.push({text:row.text,authorName:name || clean(row.authorMark) || 'Nieznany uczestnik'});
    }
    return products;
  }
  return {guestProducts,buyerName,buyerIcon};
})();
