const { cmd } = require('../arslan');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

cmd({
    pattern: "vv",
    alias: ["viewonce", "view", "open"],
    react: "🥺",
    desc: "View-once media retrieve karo (sirf owner)",
    category: "owner",
    filename: __filename
},
async (conn, mek, m, { from, isCreator, reply }) => {
    try {
        if (!isCreator)
            return reply("*YEH COMMAND SIRF BOT OWNER KE LIYE HAI 😎");

        if (!m.quoted)
            return reply(
                "*🥺 KISI VIEW ONCE PHOTO / VIDEO / AUDIO KO REPLY KARO*\n\n" +
                "*Phir likho:* `.vv`\n\n" +
                "*Phir dekho kamal 😎*"
            );

        // quoted message nikalo (framework ke hisab se alag jagah ho sakta hai)
        let raw = m.quoted.message || m.quoted.msg || m.quoted;

        // baar baar wrap hone wale wrappers ko kholo
        const unwrap = (obj) => {
            if (!obj || typeof obj !== "object") return obj;
            if (obj.viewOnceMessage?.message)
                return unwrap(obj.viewOnceMessage.message);
            if (obj.viewOnceMessageV2?.message)
                return unwrap(obj.viewOnceMessageV2.message);
            if (obj.viewOnceMessageV2Extension?.message)
                return unwrap(obj.viewOnceMessageV2Extension.message);
            if (obj.documentWithCaptionMessage?.message)
                return unwrap(obj.documentWithCaptionMessage.message);
            if (obj.ephemeralMessage?.message)
                return unwrap(obj.ephemeralMessage.message);
            return obj;
        };

        let msg = unwrap(raw);

        // messageContextInfo hata ke actual media type nikalo
        const ignoreKeys = ["messageContextInfo", "senderKeyDistributionMessage"];
        const type = Object.keys(msg).find(k => !ignoreKeys.includes(k));

        if (!type)
            return reply("*❌ IS MESSAGE ME KOI MEDIA NAHI MILA 🥺");

        // caption nikalo (inner message se)
        const inner = msg[type] || {};
        const caption = inner.caption || m.quoted.text || "";

        // helper: media ko buffer me download karo
        const streamToBuffer = async (stream) => {
            const chunks = [];
            for await (const chunk of stream) chunks.push(chunk);
            return Buffer.concat(chunks);
        };

        let mediaType, content;

        if (type === "imageMessage") {
            mediaType = "image";
            const stream = await downloadContentFromMessage(inner, "image");
            const buffer = await streamToBuffer(stream);
            content = { image: buffer, caption };
        }
        else if (type === "videoMessage") {
            mediaType = "video";
            const stream = await downloadContentFromMessage(inner, "video");
            const buffer = await streamToBuffer(stream);
            content = { video: buffer, caption };
        }
        else if (type === "audioMessage") {
            mediaType = "audio";
            const stream = await downloadContentFromMessage(inner, "audio");
            const buffer = await streamToBuffer(stream);
            content = {
                audio: buffer,
                mimetype: inner.mimetype || "audio/mp4",
                ptt: false
            };
        }
        else if (type === "documentMessage") {
            mediaType = "document";
            const stream = await downloadContentFromMessage(inner, "document");
            const buffer = await streamToBuffer(stream);
            content = {
                document: buffer,
                mimetype: inner.mimetype || "application/octet-stream",
                fileName: inner.fileName || "file",
                caption
            };
        }
        else {
            return reply("*❌ YE VIEW ONCE MEDIA SUPPORT NAHI KARTA 🥺*");
        }

        await conn.sendMessage(from, content, { quoted: mek });

    } catch (e) {
        console.log("VV ERROR:", e);
        reply("*❌ VIEW ONCE OPEN KARNE ME ERROR AYA 🥺*");
    }
});