import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { Assets } from '../src/assets.js'
import { placeless } from '../src/exif.js'
import { open, temp } from './site.js'

/** A photo as a phone writes it: the camera, which way is up, the place and a title. */
function photo(order = 'LE') {
  const number = (size) => (...all) => {
    const out = Buffer.alloc(size * all.length)
    for (const [i, one] of all.entries()) out[`writeUInt${size * 8}${order}`](one, i * size)
    return out
  }
  const [short, long] = [number(2), number(4)]
  const entry = (tag, kind, count, value) => Buffer.concat([short(tag, kind), long(count), value])
  const [camera, north, east] = [Buffer.from('iPhone 15\0'), long(41, 1, 18, 1, 4012, 100), long(69, 1, 16, 1, 4734, 100)]
  const [CAMERA, UP, TITLE] = [entry(0x0110, 2, camera.length, long(62)), entry(0x0112, 3, 1, short(6, 0)), entry(0x9c9b, 1, 4, Buffer.from('T\0\0\0'))]
  const place = [short(4), entry(1, 2, 2, Buffer.from('N\0\0\0')), entry(2, 5, 3, long(126)), entry(3, 2, 2, Buffer.from('E\0\0\0')), entry(4, 5, 3, long(150)), long(0)]
  const head = [Buffer.from(order === 'LE' ? 'II' : 'MM'), short(42), long(8)]
  const exif = Buffer.concat([...head, short(4), CAMERA, UP, entry(0x8825, 4, 1, long(72)), TITLE, long(0), camera, ...place, north, east])
  const words = `<rdf:Description exif:GPSLatitude="41,18.668N" exif:ColorSpace="1" drone-dji:GpsLongitude='+69.279'><exif:GPSLongitude>69,16.789E</exif:GPSLongitude>\n<dc:title>T</dc:title></rdf:Description>`
  const part = (kind, ...body) => {
    const all = Buffer.concat(body.map((one) => Buffer.from(one)))
    const size = Buffer.alloc(2)
    size.writeUInt16BE(all.length + 2)
    return Buffer.concat([Buffer.from([0xff, kind]), size, all])
  }
  const picture = Buffer.concat([Buffer.from([0xff, 0xd8]), part(0xe0, 'JFIF\0'), part(0xe1, 'Exif\0\0', exif), part(0xe1, 'http://ns.adobe.com/xap/1.0/\0', words), part(0xda, 'light'), Buffer.from([1, 2, 0xff, 0xd9])])
  // A phone puts a second one behind it, for bright screens.
  const bytes = Buffer.concat([picture, picture])
  return { bytes, list: [short(3), CAMERA, UP, TITLE, long(0)], secret: [north, east, ...['41,18', '69,16', '+69.2'].map((one) => Buffer.from(one))], camera }
}

test('фото не уносит на сайт место, где его сняли', async () => {
  for (const order of ['LE', 'BE']) {
    const { bytes, list, secret, camera } = photo(order)
    const clean = placeless(bytes)
    assert.deepEqual(secret.map((one) => [bytes.includes(one), clean.includes(one)]), secret.map(() => [true, false]))
    // All else is where it was, and the way up is known.
    assert.equal(clean.length, bytes.length)
    for (const one of [Buffer.concat(list), camera, 'exif:ColorSpace="1"', '<dc:title>T</dc:title>']) assert.ok(clean.includes(one))
    assert.deepEqual(clean.subarray(-11), bytes.subarray(-11))
    assert.equal(placeless(clean), clean, 'there is nothing more to take out')
  }
  // Nothing happens to a photo that does not tell, to one that is broken, and to other pictures.
  const cut = photo().bytes.subarray(0, 60)
  for (const one of [cut, Buffer.from([0xff, 0xd8, 0xff, 0xe1]), Buffer.from([0xff, 0xd8]), Buffer.from('GIF89a'), Buffer.alloc(0)]) assert.equal(placeless(one), one)
  const { bytes, secret } = photo()
  const assets = new Assets(temp('exif'))
  const { kept } = await assets.keep(bytes.toString('base64'))
  assert.ok(!assets.read(kept).includes(secret[0]))
})

test('фото, которое уже лежит в проекте вместе с местом съёмки, второй раз туда не кладётся', async (t) => {
  const { bytes } = photo()
  const site = await open('', { files: { 'src/Page.tsx': 'export const Page = () => <img src="/images/a.jpg" alt="" />\n', 'public/images/a.jpg': Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]), 'public/images/b.jpg': bytes } })
  t.after(() => site.close())
  const [{ id }] = Object.values((await site.call('model')).elements)
  const { kept } = await site.call('picture-keep', { data: bytes.toString('base64') })
  const { edits } = await site.call('edit', { edit: { type: 'picture', ids: [id], src: '/images/a.jpg', kept, name: 'IMG_1.jpg' } })
  assert.deepEqual(edits.map((e) => [e.type, path.posix.basename(e.picture.file)]), [['picture', 'b.jpg']])
})
