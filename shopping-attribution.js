'use strict';
const ShoppingAttribution=(()=>{
  // The shopping service currently reserves this nickname for the list owner.
  const ownerName='Robert';
  const segmenter=typeof Intl.Segmenter==='function' ? new Intl.Segmenter('pl',{granularity:'grapheme'}) : null;
  const clean=value=>typeof value==='string' ? value.trim().normalize('NFC') : '';
  const key=name=>name.normalize('NFKC').toUpperCase().toLowerCase();

  function buyerName(row,fallbackName=''){
    return row.done ? clean(row.by) || clean(row.buyer) || clean(fallbackName) : '';
  }

  function authorMarks(members=[],rows=[]){
    const names=new Map();
    function include(value){
      const name=clean(value);
      if(name && !names.has(key(name)))names.set(key(name),name);
    }
    include(ownerName);
    for(const member of members)include(typeof member==='string' ? member : member?.nick);
    for(const row of rows){
      include(row.authorName);
      include(row.by || row.buyer);
    }

    // Only the two neighbouring names in sorted order can share the longest prefix.
    const sorted=[...names.keys()].sort(),marks=new Map();
    for(const [index,nameKey] of sorted.entries()){
      const name=names.get(nameKey);
      const letters=segmenter ? Array.from(segmenter.segment(name),part=>part.segment) : Array.from(name);
      let mark='';
      for(const letter of letters){
        mark+=letter;
        const prefix=key(mark);
        if(mark.trimEnd()===mark && !sorted[index-1]?.startsWith(prefix) && !sorted[index+1]?.startsWith(prefix))break;
      }
      marks.set(nameKey,mark);
    }

    return row=>{
      const name=clean(row.authorName),savedMark=clean(row.authorMark);
      const guest=row.authorRole==='guest' || !!row.guestKey || !!row.addedId || typeof row.canDelete==='boolean';
      if(row.authorRole==='owner' || (!guest && (!name || key(name)===key(ownerName))))return '';
      if(!name)return savedMark;
      // Older invitations allowed identical nicknames. Only the server knows their join order.
      const numbered=savedMark.match(/^(.*) ([1-9]\d*)$/u);
      if(numbered && key(numbered[1])===key(name))return savedMark;
      return marks.get(key(name)) || savedMark;
    };
  }
  return {authorMarks,buyerName};
})();
