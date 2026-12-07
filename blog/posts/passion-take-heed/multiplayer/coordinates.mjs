export function readCoordinates(column,row){
  const valid=value=>typeof value==='string'&&/^(?:[1-9]|[12][0-9]|3[0-2])$/.test(value);
  return valid(column)&&valid(row)?{x:Number(column)-1,y:Number(row)-1}:null;
}
export function bindCoordinates(column,row,select){
  const update=()=>{const cell=readCoordinates(column.value,row.value);if(cell)select(cell.x,cell.y);};
  for(const input of [column,row]){input.addEventListener('input',update);input.addEventListener('change',update);}
}
