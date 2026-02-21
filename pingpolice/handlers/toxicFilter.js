const db = require("../utils/database");
const fs = require("fs");
const path = require("path");

// Load toxic config dynamically to pick up changes without restarting
function getToxicConfig() {
    const configPath = path.join(__dirname, "../utils/toxicWords.json");
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

/**
 * Parses duration string to milliseconds
 * @param {string} input - Duration like "10m", "1h", "1d"
 * @returns {number|null} - Duration in milliseconds or null if invalid
 */
function parseDuration(input) {
    if (!input) return null;

    const match = input.match(/^(\d+)(s|m|h|d|w)$/i);
    if (!match) return null;

    const value = parseInt(match[1]);
    const unit = match[2].toLowerCase();

    const map = {
        s: 1000,
        m: 60000,
        h: 3600000,
        d: 86400000,
        w: 604800000
    };

    return value * map[unit];
}

/**
 * Normalizes leetspeak substitutions
 * Converts common leetspeak to regular letters
 * @param {string} text - Text to normalize
 * @returns {string} - Normalized text
 */
function normalizeLeetspeak(text) {
    const leetspeakMap = {
        '1': 'i', '2': 'z', '3': 'e', '4': 'a', '5': 's', '6': 'g', '7': 't', '8': 'b', '9': 'g', '0': 'o',
        '!': 'i', '@': 'a', '$': 's', '%': 'x', '^': 'y', '&': 'g', '*': 'x', '(': 'c', ')': 'o',
        '|': 'l', '\\': 'l', '/': 'l', '[': 'c', ']': 'c', '{': 'c', '}': 'c',
        '<': 'c', '>': 'c', '_': '', '-': '', '.': '', ',': '', ':': '', ';': '',
        '~': 's', '`': 'l', ' ': ''
    };
    
    let normalized = text.toLowerCase();
    for (const [leet, letter] of Object.entries(leetspeakMap)) {
        normalized = normalized.split(leet).join(letter);
    }
    return normalized;
}

/**
 * Removes character insertions (like n.i.g.g.e.r, b-i-t-c-h)
 * @param {string} text - Text to process
 * @returns {string} - Text with insertions removed
 */
function removeCharacterInsertions(text) {
    // Remove periods, dashes, underscores, and common separators between letters
    return text.replace(/[.\-_/,;:|\\\/!@#$%^&*()+=<>{}[\]~`"\s]+/g, '');
}

/**
 * Checks if a message contains toxic words with anti-bypass detection
 * @param {string} content - Message content to check
 * @returns {boolean} - True if toxic words found
 */
function containsToxicWords(content) {
    const toxicConfig = getToxicConfig();
    if (!content || !toxicConfig.enabled) return false;

    const lowerContent = content.toLowerCase();
    
    // Original check
    for (const word of toxicConfig.words) {
        const regex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
        if (regex.test(lowerContent)) {
            return true;
        }
    }
    
    // Anti-bypass: Normalize and check again
    // This catches: n1gger, b!tch, f@ggot, etc.
    const normalized = normalizeLeetspeak(lowerContent);
    for (const word of toxicConfig.words) {
        const regex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
        if (regex.test(normalized)) {
            return true;
        }
    }
    
    // Anti-bypass: Remove character insertions and check
    // This catches: n.i.g.g.e.r, b-i-t-c-h, n_i_g_g_e_r, etc.
    const noInsertions = removeCharacterInsertions(lowerContent);
    for (const word of toxicConfig.words) {
        const regex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
        if (regex.test(noInsertions)) {
            return true;
        }
    }
    
    // Anti-bypass: Combine both normalization techniques
    // This catches: n.1.g.g.3.r, b.i.t.c.h, etc.
    const fullyNormalized = removeCharacterInsertions(normalized);
    for (const word of toxicConfig.words) {
        const regex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
        if (regex.test(fullyNormalized)) {
            return true;
        }
    }
    
    return false;
}

/**
 * Handles toxic word detection and takes appropriate action
 * @param {Client} client - Discord client
 * @param {Message} message - The message that triggered the filter
 * @returns {Promise<boolean>} - True if toxic content was found and handled
 */
async function handleToxicFilter(client, message) {
    const toxicConfig = getToxicConfig();
    
    // Skip if filter is disabled
    if (!toxicConfig.enabled) return false;
    
    // Skip bot messages
    if (message.author.bot) return false;
    
    // Skip DMs - only filter in guilds
    if (!message.guild) return false;

    // Check if user has an exempt role
    let hasExemptRole = false;
    if (toxicConfig.exemptRoles && toxicConfig.exemptRoles.length > 0) {
        try {
            const member = await message.guild.members.fetch(message.author.id);
            if (member && member.roles) {
                const userRoleIds = member.roles.cache.map(role => role.id);
                hasExemptRole = userRoleIds.some(roleId => toxicConfig.exemptRoles.includes(roleId));
                if (hasExemptRole) {
                    console.log(`[ToxicFilter] User ${message.author.tag} has exempt role, checking for toxic content...`);
                }
            }
        } catch (err) {
            console.error(`[ToxicFilter] Error checking exempt roles: ${err.message}`);
        }
    }

    // Check if message contains toxic words
    if (!containsToxicWords(message.content)) return false;

    // If user has exempt role and said toxic content, reply with the special message
    if (hasExemptRole) {
        console.log(`[ToxicFilter] Exempt user ${message.author.tag} said toxic content, sending limit warning`);
        
        try {
            await message.reply("dark joke is fun but with in limit");
        } catch (err) {
            console.error(`[ToxicFilter] Failed to send exempt warning: ${err.message}`);
        }
        
        // Don't delete the message, just let it pass with the warning
        return false;
    }

    console.log(`[ToxicFilter] Detected toxic message from ${message.author.tag} (${message.author.id}) in ${message.guild.name}`);

    try {
        // Delete the toxic message
        await message.delete();
        console.log(`[ToxicFilter] Deleted toxic message from ${message.author.tag}`);
        
        // Warn the user if enabled
        if (toxicConfig.warnUser) {
            try {
                const warnEmbed = {
                    color: 0xFF0000,
                    title: "⚠️ Warning: Toxic Language Detected",
                    description: `Your message was removed for containing inappropriate language.`,
                    fields: [
                        {
                            name: "📝 Removed Content",
                            value: "The content violated our community guidelines.",
                            inline: false
                        },
                        {
                            name: "⚖️ Action Taken",
                            value: "Message deleted",
                            inline: true
                        },
                        {
                            name: "💡 Next Time",
                            value: "Please keep the conversation respectful.",
                            inline: false
                        }
                    ],
                    footer: {
                        text: "PingPolice • This is an automated warning"
                    },
                    timestamp: new Date().toISOString()
                };
                
                await message.author.send({ embeds: [warnEmbed] }).catch(() => {});
            } catch (err) {
                console.log(`[ToxicFilter] Could not DM user: ${err.message}`);
            }
        }

        // Take action based on configuration
        if (toxicConfig.action === "mute") {
            try {
                const durationMs = parseDuration(toxicConfig.timeoutDuration);
                if (durationMs) {
                    await message.member.timeout(durationMs, "Automated: Toxic language detected");
                    console.log(`[ToxicFilter] Timed out ${message.author.tag} for ${toxicConfig.timeoutDuration}`);
                    
                    // Notify user about timeout
                    const timeoutEmbed = {
                        color: 0xFF0000,
                        title: "🔇 You Have Been Timed Out",
                        description: `You were timed out for using inappropriate language.`,
                        fields: [
                            {
                                name: "⏱️ Duration",
                                value: toxicConfig.timeoutDuration,
                                inline: true
                            },
                            {
                                name: "📝 Reason",
                                value: "Toxic language",
                                inline: false
                            }
                        ],
                        timestamp: new Date().toISOString()
                    };
                    await message.author.send({ embeds: [timeoutEmbed] }).catch(() => {});
                }
            } catch (err) {
                console.error(`[ToxicFilter] Failed to timeout user: ${err.message}`);
            }
        }

        // Notify admins if enabled
        if (toxicConfig.notifyAdmins) {
            const pingData = db.getData();
            const admins = pingData.admins || [];
            
            const adminEmbed = {
                color: 0xFF0000,
                title: "🚨 Toxic Language Detected",
                fields: [
                    {
                        name: "👤 User",
                        value: `${message.author.tag} (${message.author.id})`,
                        inline: false
                    },
                    {
                        name: "🏠 Server",
                        value: `${message.guild.name} (${message.guild.id})`,
                        inline: true
                    },
                    {
                        name: "#️⃣ Channel",
                        value: message.channel.name,
                        inline: true
                    },
                    {
                        name: "⚖️ Action Taken",
                        value: "Message deleted" + (toxicConfig.action === "mute" ? " + User timed out" : ""),
                        inline: false
                    }
                ],
                timestamp: new Date().toISOString()
            };

            for (const adminId of admins) {
                try {
                    const adminUser = await client.users.fetch(adminId);
                    await adminUser.send({ embeds: [adminEmbed] });
                } catch (err) {
                    console.log(`[ToxicFilter] Could not notify admin ${adminId}: ${err.message}`);
                }
            }
        }

        // Log to channel if configured
        if (toxicConfig.logToChannel) {
            try {
                const logChannel = await client.channels.fetch(toxicConfig.logToChannel);
                if (logChannel) {
                    const logEmbed = {
                        color: 0xFF0000,
                        title: "Toxic Language Log",
                        fields: [
                            {
                                name: "👤 User",
                                value: `${message.author.tag}`,
                                inline: true
                            },
                            {
                                name: "🆔 ID",
                                value: message.author.id,
                                inline: true
                            },
                            {
                                name: "🏠 Server",
                                value: message.guild.name,
                                inline: true
                            },
                            {
                                name: "#️⃣ Channel",
                                value: `<#${message.channel.id}>`,
                                inline: true
                            },
                            {
                                name: "⚖️ Action",
                                value: "Deleted" + (toxicConfig.action === "mute" ? " + Muted" : ""),
                                inline: false
                            }
                        ],
                        timestamp: new Date().toISOString()
                    };
                    await logChannel.send({ embeds: [logEmbed] });
                }
            } catch (err) {
                console.error(`[ToxicFilter] Failed to log to channel: ${err.message}`);
            }
        }

        return true;
    } catch (err) {
        console.error(`[ToxicFilter] Error handling toxic message: ${err.message}`);
        return false;
    }
}

module.exports = {
    handleToxicFilter,
    containsToxicWords
};
