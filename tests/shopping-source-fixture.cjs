// Journal and compatibility tests exercise the summary via its voice action.
// The normal shopping button opens the owner's paper instead.
exports.openSourceShopping=page=>page.evaluate(()=>applyVoiceUiAction(null,{type:'shopping_summary'}));
