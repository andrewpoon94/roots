// Generate simple placeholder PWA icons
// These are minimal green squares - replace with proper branded icons

const fs = require('fs');
const path = require('path');

// Minimal PNG generator for solid color squares
function createPNG(size, r, g, b) {
	// PNG signature
	const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

	// IHDR chunk
	const ihdrData = Buffer.alloc(13);
	ihdrData.writeUInt32BE(size, 0);  // width
	ihdrData.writeUInt32BE(size, 4);  // height
	ihdrData.writeUInt8(8, 8);        // bit depth
	ihdrData.writeUInt8(2, 9);        // color type (RGB)
	ihdrData.writeUInt8(0, 10);       // compression
	ihdrData.writeUInt8(0, 11);       // filter
	ihdrData.writeUInt8(0, 12);       // interlace

	const ihdr = createChunk('IHDR', ihdrData);

	// IDAT chunk (image data)
	const zlib = require('zlib');

	// Create raw image data (filter byte + RGB for each pixel)
	const rowSize = 1 + size * 3;  // filter byte + RGB pixels
	const rawData = Buffer.alloc(rowSize * size);

	for (let y = 0; y < size; y++) {
		const rowOffset = y * rowSize;
		rawData[rowOffset] = 0;  // no filter
		for (let x = 0; x < size; x++) {
			const pixelOffset = rowOffset + 1 + x * 3;
			rawData[pixelOffset] = r;
			rawData[pixelOffset + 1] = g;
			rawData[pixelOffset + 2] = b;
		}
	}

	const compressed = zlib.deflateSync(rawData);
	const idat = createChunk('IDAT', compressed);

	// IEND chunk
	const iend = createChunk('IEND', Buffer.alloc(0));

	return Buffer.concat([signature, ihdr, idat, iend]);
}

function createChunk(type, data) {
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length);

	const typeBuffer = Buffer.from(type);
	const crc = crc32(Buffer.concat([typeBuffer, data]));

	const crcBuffer = Buffer.alloc(4);
	crcBuffer.writeUInt32BE(crc >>> 0);

	return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

// CRC32 implementation
function crc32(buffer) {
	let crc = 0xffffffff;
	const table = makeCRCTable();

	for (let i = 0; i < buffer.length; i++) {
		crc = (crc >>> 8) ^ table[(crc ^ buffer[i]) & 0xff];
	}

	return crc ^ 0xffffffff;
}

function makeCRCTable() {
	const table = new Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) {
			c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		}
		table[n] = c;
	}
	return table;
}

// Generate icons
const iconsDir = path.join(__dirname, '..', 'static', 'icons');

// Sage green color (#16a34a = RGB 22, 163, 74)
const icons = [
	{ name: 'icon-192.png', size: 192 },
	{ name: 'icon-512.png', size: 512 },
	{ name: 'icon-512-maskable.png', size: 512 }
];

icons.forEach(({ name, size }) => {
	const png = createPNG(size, 22, 163, 74);
	fs.writeFileSync(path.join(iconsDir, name), png);
	console.log(`Created ${name} (${size}x${size})`);
});

console.log('\nPlaceholder icons created! Replace these with proper branded icons.');
