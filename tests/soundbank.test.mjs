import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {soundBank,soundNames,soundURL} from '../src/adventure/soundbank.mjs'

test('13 个声部均为实际单声道 PCM；环境音准确循环八秒、无削波',()=>{
  assert.equal(Object.keys(soundNames).length,13)
  for(const id in soundNames){
    const bytes=readFileSync(new URL(soundURL(id)))
    assert.equal(bytes.toString('ascii',0,4),'RIFF')
    assert.equal(bytes.toString('ascii',8,12),'WAVE')
    assert.equal(bytes.readUInt16LE(20),1)
    assert.equal(bytes.readUInt16LE(22),1)
    assert.equal(bytes.readUInt32LE(24),22050)
    assert.equal(bytes.readUInt16LE(34),16)
    let max=0
    for(let i=44;i<bytes.length;i+=2)max=Math.max(max,Math.abs(bytes.readInt16LE(i)))
    assert.ok(max>1000&&max<32767,id)
    if(['water','paper','choir'].includes(id))assert.equal(bytes.length,44+22050*8*2)
    else assert.equal(bytes.readInt16LE(bytes.length-2),0)
  }
})

test('声景切房只保留一条，地图暂停与静音同时停下动作音',()=>{
  const active=new Set()
  const bank=soundBank({},url=>({
    play(){active.add(url);return Promise.resolve()},
    pause(){active.delete(url)}
  }))
  bank.scene(6,true)
  assert.deepEqual([...active],[soundURL('water')])
  bank.scene(7,true)
  bank.play('archive')
  assert.deepEqual([...active],[soundURL('paper'),soundURL('archive')])
  bank.scene(7,false)
  assert.equal(active.size,0)
})
