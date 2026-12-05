'use strict';
const ShoppingAttribution=(()=>{
  // The shopping service currently reserves this nickname for the list owner.
  const ownerName='Robert';
  const clean=value=>typeof value==='string' ? value.trim().normalize('NFC') : '';
  const key=name=>name.normalize('NFKC').toUpperCase().toLowerCase();

  function buyerName(row,fallbackName=''){
    return row.done ? clean(row.by) || clean(row.buyer) || clean(fallbackName) : '';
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
  return {guestProducts,buyerName};
})();
