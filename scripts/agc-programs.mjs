// Rebuild the immutable flight program images. Normal builds and the
// offline game use the checked-in data and have no network dependency.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {join} from 'node:path'
const revision='357ffb6a8e020c46e06df28e63cd9407fe25a968'
const sources={
  Comanche055:'5a910b1d69cf9ef3b0f1ecc241271e0dd15f27e305d533028061ed2b71ffafcf',
  Luminary099:'edad1f7d07f2ac9b35ac47a96b223cbbe96535c0ea1daf323e2e830a924abe93'
}
for(const [name,digest] of Object.entries(sources)){
  const url=`https://raw.githubusercontent.com/virtualagc/virtualagc/${revision}/${name}/${name}.binsource`
  const source=process.argv[2]?await readFile(join(process.argv[2],name+'-'+name+'.binsource'),'utf8'):await (await fetch(url)).text()
  assert.equal(createHash('sha256').update(source).digest('hex'),digest,name+' listing differs')
  assert.match(source,/Copyright:\s+Public domain/)
  const bytes=Buffer.alloc(36*2048)
  const banks=new Set()
  let bank=-1,index=1024
  for(const line of source.split('\n')){
    const text=line.split(';')[0].trim()
    if(!text)continue
    if(text.startsWith('BANK=')){
      assert.equal(index,1024)
      bank=parseInt(text.slice(5),8)
      assert.ok(bank>=0&&bank<36&&!banks.has(bank))
      banks.add(bank)
      index=0
    }else for(const word of text.split(/\s+/)){
      assert.match(word,/^([0-7]{5}|@)$/)
      assert.ok(index<1024)
      bytes.writeUInt16BE(word==='@'?0:parseInt(word,8),2*(bank*1024+index++))
    }
  }
  assert.equal(index,1024)
  assert.equal(banks.size,36)
  // One base64 line per bank in numeric, not physical rope, order.
  const data=Array.from({length:36},(_,i)=>bytes.subarray(i*2048,i*2048+2048).toString('base64'))
  const file=new URL('../src/agc/'+name+'.json',import.meta.url)
  await writeFile(file,JSON.stringify({url,rights:'Public domain',banks:data},null,2)+'\n')
  console.log(name,createHash('sha256').update(bytes).digest('hex'))
}
