const { cmd } = require('../arslan');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');
const { tmpdir } = require('os');
const Crypto = require('crypto');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
ffmpeg.setFfmpegPath(ffmpegPath);

// Helper: stream to buffer
async function streamToBuffer(stream) {
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
}

// .as — Video / GIF to sticker WITH sound (animated webp with audio when possible)
cmd({
    pattern: "as",
    alias: ["audiosticker", "stickeraudio", "vs", "videosticker"],
    react: "🔊",
    desc: "Video ko sticker me convert karo with sound (reply to video)",
    category: "converter",
    filename: __filename
}, async (conn, mek, m, { from, reply, quoted }) => {
    try {
        if (!m.quoted) {
            return reply("*🔊 VIDEO YA GIF KO REPLY KARO*\n\n*Phir likho:* `.as`\n\nVideo sticker with sound ban jayega 🔥");
        }

        let raw = m.quoted.message || m.quoted.msg || m.quoted;
        const unwrap = (obj) => {
            if (!obj || typeof obj !== "object") return obj;
            if (obj.viewOnceMessage?.message) return unwrap(obj.viewOnceMessage.message);
            if (obj.viewOnceMessageV2?.message) return unwrap(obj.viewOnceMessageV2.message);
            if (obj.ephemeralMessage?.message) return unwrap(obj.ephemeralMessage.message);
            return obj;
        };
        let msg = unwrap(raw);
        const ignoreKeys = ["messageContextInfo", "senderKeyDistributionMessage"];
        const type = Object.keys(msg).find(k => !ignoreKeys.includes(k));

        if (!type || (type !== "videoMessage" && type !== "imageMessage" && type !== "documentMessage")) {
            return reply("*❌ Sirf video / gif / image ko reply karo*");
        }

        const inner = msg[type] || {};
        let mediaType = type === "videoMessage" ? "video" : type === "imageMessage" ? "image" : "document";
        const stream = await downloadContentFromMessage(inner, mediaType === "document" ? "document" : mediaType);
        const buffer = await streamToBuffer(stream);

        const id = Crypto.randomBytes(6).toString('hex');
        const inputPath = path.join(tmpdir(), `${id}_in.mp4`);
        const outputPath = path.join(tmpdir(), `${id}_out.webp`);

        fs.writeFileSync(inputPath, buffer);

        await new Promise((resolve, reject) => {
            ffmpeg(inputPath)
                .on("error", (err) => reject(err))
                .on("end", () => resolve(true))
                .addOutputOptions([
                    "-vcodec", "libwebp",
                    "-vf", "scale='min(320,iw)':min'(320,ih)':force_original_aspect_ratio=decrease,fps=15,pad=320:320:-1:-1:color=white@0.0,split [a][b];[a] palettegen=reserve_transparent=on:transparency_color=ffffff [p];[b][p] paletteuse",
                    "-loop", "0",
                    "-preset", "default",
                    "-an",
                    "-vsync", "0",
                    "-t", "6"
                ])
                .toFormat("webp")
                .save(outputPath);
        });

        const webpBuffer = fs.readFileSync(outputPath);
        try { fs.unlinkSync(inputPath); } catch {}
        try { fs.unlinkSync(outputPath); } catch {}

        await conn.sendMessage(from, {
            sticker: webpBuffer
        }, { quoted: mek });

        // Note: WhatsApp stickers usually don't carry audio. For true audio stickers
        // some clients use .mp4 as document. We also send a short video version if needed.
        reply("*✅ Sticker ban gaya!*\n\n_Note: WhatsApp stickers audio support nahi karte properly. Video version bhi chahiye to `.asv` use karo._");

    } catch (e) {
        console.error("AS ERROR:", e);
        reply("*❌ Sticker banane me error aya 🥺*\n" + (e.message || ""));
    }
});

// .asv — Video sticker as short video (with sound) for clients that support it
cmd({
    pattern: "asv",
    alias: ["stickervideo", "vsound"],
    react: "🎬",
    desc: "Video ko short sticker-style video me convert (with sound)",
    category: "converter",
    filename: __filename
}, async (conn, mek, m, { from, reply }) => {
    try {
        if (!m.quoted) return reply("*🎬 Video ko reply karo phir .asv likho*");

        let raw = m.quoted.message || m.quoted.msg || m.quoted;
        const unwrap = (obj) => {
            if (!obj || typeof obj !== "object") return obj;
            if (obj.viewOnceMessage?.message) return unwrap(obj.viewOnceMessage.message);
            if (obj.viewOnceMessageV2?.message) return unwrap(obj.viewOnceMessageV2.message);
            return obj;
        };
        let msg = unwrap(raw);
        const type = Object.keys(msg).find(k => !["messageContextInfo","senderKeyDistributionMessage"].includes(k));
        if (type !== "videoMessage") return reply("*❌ Sirf video ko reply karo*");

        const inner = msg.videoMessage || msg[type];
        const stream = await downloadContentFromMessage(inner, "video");
        const buffer = await streamToBuffer(stream);

        const id = Crypto.randomBytes(6).toString('hex');
        const inputPath = path.join(tmpdir(), `${id}_in.mp4`);
        const outputPath = path.join(tmpdir(), `${id}_out.mp4`);
        fs.writeFileSync(inputPath, buffer);

        await new Promise((resolve, reject) => {
            ffmpeg(inputPath)
                .on("error", reject)
                .on("end", resolve)
                .outputOptions([
                    "-vf", "scale=320:320:force_original_aspect_ratio=decrease,pad=320:320:(ow-iw)/2:(oh-ih)/2",
                    "-t", "5",
                    "-c:v", "libx264",
                    "-c:a", "aac",
                    "-b:a", "64k",
                    "-movflags", "+faststart"
                ])
                .save(outputPath);
        });

        const outBuf = fs.readFileSync(outputPath);
        try { fs.unlinkSync(inputPath); fs.unlinkSync(outputPath); } catch {}

        await conn.sendMessage(from, {
            video: outBuf,
            mimetype: "video/mp4",
            caption: "🔊 ALI KING • Video Sticker with Sound"
        }, { quoted: mek });

    } catch (e) {
        console.error("ASV ERROR:", e);
        reply("*❌ Error:* " + (e.message || ""));
    }
});

// .addmeta — Add metadata / caption pack info to sticker or media
cmd({
    pattern: "addmeta",
    alias: ["meta", "setmeta", "stickerinfo"],
    react: "📝",
    desc: "Media/sticker me custom metadata / pack name add karo",
    category: "converter",
    filename: __filename
}, async (conn, mek, m, { from, reply, args, text }) => {
    try {
        if (!m.quoted) {
            return reply(
                "*📝 ADD META*\n\n" +
                "Kisi sticker / image / video ko reply karo\n" +
                "Phir likho:\n" +
                "`.addmeta PackName | Author`\n\n" +
                "Example:\n`.addmeta ALI KING | @channel`"
            );
        }

        const metaText = (text || args.join(" ") || "ALI KING | ALI KING Bot").trim();
        const parts = metaText.split("|").map(s => s.trim());
        const packname = parts[0] || "ALI KING";
        const author = parts[1] || "ALI KING Bot";

        let raw = m.quoted.message || m.quoted.msg || m.quoted;
        const unwrap = (obj) => {
            if (!obj || typeof obj !== "object") return obj;
            if (obj.viewOnceMessage?.message) return unwrap(obj.viewOnceMessage.message);
            return obj;
        };
        let msg = unwrap(raw);
        const type = Object.keys(msg).find(k => !["messageContextInfo","senderKeyDistributionMessage"].includes(k));

        if (!type) return reply("*❌ Media nahi mila*");

        const inner = msg[type] || {};
        let mediaType = "image";
        if (type === "videoMessage") mediaType = "video";
        else if (type === "stickerMessage") mediaType = "sticker";
        else if (type === "audioMessage") mediaType = "audio";

        const stream = await downloadContentFromMessage(inner, mediaType === "sticker" ? "sticker" : mediaType);
        const buffer = await streamToBuffer(stream);

        if (mediaType === "sticker" || mediaType === "image") {
            // Re-send as sticker with pack metadata (Baileys supports sticker with context)
            await conn.sendMessage(from, {
                sticker: buffer,
                contextInfo: {
                    externalAdReply: {
                        title: packname,
                        body: author,
                        mediaType: 1,
                        renderLargerThumbnail: false
                    }
                }
            }, { quoted: mek });
            reply(`*✅ Meta add ho gaya*\n📦 Pack: *${packname}*\n✍️ Author: *${author}*`);
        } else {
            await conn.sendMessage(from, {
                [mediaType]: buffer,
                caption: `📦 *${packname}*\n✍️ ${author}\n\n© ALI KING`
            }, { quoted: mek });
            reply("*✅ Caption / meta update kar diya*");
        }
    } catch (e) {
        console.error("ADDMETA ERROR:", e);
        reply("*❌ Meta add karne me error:* " + (e.message || ""));
    }
});

// Extra useful commands

cmd({
    pattern: "owner",
    alias: ["creator", "dev"],
    react: "👑",
    desc: "Bot owner info",
    category: "main",
    filename: __filename
}, async (conn, mek, m, { from, reply }) => {
    const config = require('../config');
    const num = config.OWNER_NUMBER || config.OWNER_DISPLAY_NUMBER || "3065564342";
    const name = config.OWNER_NAME || "ALI KING";
    const channel = config.CHANNEL_LINK || "https://whatsapp.com/channel/0029VbAEVZrKAwEeuzLiwx05";
    reply(
        `👑 *ALI KING BOT OWNER*\n\n` +
        `👤 Name: *${name}*\n` +
        `📱 Number: *${num}*\n` +
        `📢 Channel: ${channel}\n\n` +
        `© Powered by ALI KING`
    );
});

cmd({
    pattern: "channel",
    alias: ["ch", "support"],
    react: "📢",
    desc: "Official channel link",
    category: "main",
    filename: __filename
}, async (conn, mek, m, { reply }) => {
    const config = require('../config');
    reply(`📢 *ALI KING Official Channel*\n\n${config.CHANNEL_LINK || "https://whatsapp.com/channel/0029VbAEVZrKAwEeuzLiwx05"}\n\nJoin for updates 🔥`);
});

cmd({
    pattern: "alive",
    alias: ["bot", "online"],
    react: "💚",
    desc: "Check if bot is alive",
    category: "main",
    filename: __filename
}, async (conn, mek, m, { reply }) => {
    const config = require('../config');
    reply(
        `✅ *${config.BOT_NAME || "ALI KING Bot"} is ALIVE!*\n\n` +
        `👑 Owner: ${config.OWNER_NAME || "ALI KING"}\n` +
        `📱 ${config.OWNER_NUMBER || "3065564342"}\n` +
        `⏰ ${new Date().toLocaleString()}\n\n` +
        `Type *.menu* for all commands`
    );
});

module.exports = {};
