import { summarize } from './reports.js';
import { typography } from './typography.js';
import { sentencePath } from '../navigation/text-path.js';

export function deskOverview(doc,order){
  const core=summarize(doc,order);
  const flat=sentencePath(doc,order);
  const notes=typography(doc,order);
  const records=core.structure.blocks.map(item=>{
    const group=core.tables.filter(table=>table.block===item.id);
    const incoming=core.references.targets.filter(row=>row.block===item.id);
    return {
      id:item.id,title:item.title,order:item.position,column:item.column,paragraphs:item.paragraphs,
      sentences:flat.filter(row=>row.block===item.id).length,
      jumpIn:incoming.reduce((total,row)=>total+row.refs.length,0),
      jumpOut:core.references.links.filter(row=>row.block===item.id).length,
      headers:group.reduce((total,row)=>total+row.headers.length,0),
      cells:group.reduce((total,row)=>total+row.entries.length,0),
      checks:notes.filter(row=>row.block===item.id).length,
    };
  });
  return { records,revision:doc.revision, document:doc.title, language:doc.lang,
    characters:core.structure.blocks.reduce((n,item)=>n+item.characters,0),
    orderIssues:core.issues, missingTargets:core.references.links.filter(row=>row.type==='missing') };
}
