const db = require("../utils/database");
const serverConfig = require("../data/server.json");
const fs = require("fs");
const path = require("path");
const { PermissionFlagsBits, ActionRowBuilder, TextInputBuilder, ModalBuilder, TextInputStyle } = require('discord.js');

// load command modules (execute functions) from ../commands directory
const commandHandlers = {};
const commandsDir = path.join(__dirname, '../commands');
if (fs.existsSync(commandsDir)) {
    for (const file of fs.readdirSync(commandsDir)) {
        if (file.endsWith('.js')) {
            const mod = require(path.join(commandsDir, file));
            if (mod.register && mod.execute && mod.register.name) {
                commandHandlers[mod.register.name] = mod.execute;
            }
        }
    }
}

/**
 * Helper function to check if user has admin/owner + Manage Server permission
 * @param {object} interaction - Discord interaction object
 * @param {string} OWNER_ID - Bot owner's Discord ID
 * @param {array} dataAdmins - Array of admin IDs from database
 * @returns {object} - { authorized: boolean, reply: object }
 */
function checkAdminPermission(interaction, OWNER_ID, dataAdmins) {
    const userId = interaction.user.id;
    
    // Check if user is owner
    const isOwner = userId === OWNER_ID;
    
    // Check if user is in database admins
    const isDbAdmin = dataAdmins && dataAdmins.includes(userId);
    
    // Check if user has Manage Server permission
    const member = interaction.member;
    const hasManageServer = member && member.permissions.has(PermissionFlagsBits.ManageGuild);
    
    // User is authorized if they are owner OR (db admin AND has Manage Server)
    const authorized = isOwner || (isDbAdmin && hasManageServer);
    
    if (!authorized) {
        return {
            authorized: false,
            reply: {
                content: "❌ You need **Admin** permission (Manage Server) to use this command.\n\n**Requirements:**\n• Be the bot owner, OR\n• Be a registered admin AND have Manage Server permission",
                ephemeral: true
            }
        };
    }
    
    return { authorized: true, reply: null };
}


// copy of parseDuration from messagehandler – could be moved to utils if reused
function parseDuration(input) {
    if (!input) return null;
    const match = input.match(/(\d+)(s|m|h|d|w)/);
    if (!match) return null;
    const value = parseInt(match[1]);
    const unit = match[2];
    const map = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 };
    return value * map[unit];
}

module.exports = async (client, interaction, OWNER_ID) => {

    // Handle button interactions
    if (interaction.isButton()) {
        const customId = interaction.customId;
        
        // Check if this is an invite approval/deny button
        if (customId.startsWith('invite_approve_') || customId.startsWith('invite_deny_')) {
            // Only owner can respond to these buttons
            if (interaction.user.id !== OWNER_ID) {
                return interaction.reply({ content: "❌ Only the bot owner can use this button.", ephemeral: true });
            }
            
            const isApprove = customId.startsWith('invite_approve_');
            const guildId = customId.replace('invite_approve_', '').replace('invite_deny_', '');
            
            try {
                const guild = await client.guilds.fetch(guildId);
                
                if (!guild) {
                    return interaction.reply({ content: "❌ Could not find that server.", ephemeral: true });
                }
                
                if (isApprove) {
                    // Add to approved guilds
                    if (!serverConfig.approvedGuilds) {
                        serverConfig.approvedGuilds = [];
                    }
                    if (!serverConfig.approvedGuilds.includes(guildId)) {
                        serverConfig.approvedGuilds.push(guildId);
                    }
                    
                    // Save to file
                    const configPath = path.join(__dirname, "../data/server.json");
                    fs.writeFileSync(configPath, JSON.stringify(serverConfig, null, 4));
                    
                    await interaction.update({
                        content: `✅ **Approved!** Bot will stay in **${guild.name}**`,
                        components: []
                    });
                    
                    console.log(`Approved guild: ${guild.name} (${guild.id})`);
                } else {
                    // Deny - leave the server and send message
                    const guildName = guild.name;
                    
                    // Try to send the message before leaving
                    try {
                        const channels = await guild.channels.fetch();
                        let textChannel = channels.find(ch => ch.type === 0 && ch.permissionsFor(guild.members.me).has('SendMessages'));
                        
                        if (textChannel) {
                            await textChannel.send("@everyone my owner force me not to join this server");
                        }
                    } catch (err) {
                        console.log(`Could not send leave message: ${err.message}`);
                    }
                    
                    // Leave the guild
                    await guild.leave();
                    
                    await interaction.update({
                        content: `❌ **Denied!** Bot has left **${guildName}**`,
                        components: []
                    });
                    
                    console.log(`Denied and left guild: ${guildName} (${guildId})`);
                }
            } catch (err) {
                console.error(`Invite button error: ${err.message}`);
                return interaction.reply({ content: `❌ Error: ${err.message}`, ephemeral: true });
            }
            
            return;
        }
        
        // Check if this is a ping action button
        if (customId.startsWith('ping_')) {
            const data = db.getData();
            if (!data.admins) data.admins = [];
            
            // Only admins can use ping buttons
            if (!data.admins.includes(interaction.user.id)) {
                return interaction.reply({ content: "❌ You are not authorized to use this button.", ephemeral: true });
            }
            
            const parts = customId.split('_');
            const action = parts[1]; // mute, ban, modban, acquit
            const pingNumber = parseInt(parts[2]);
            
            // Get ping data
            const pingEntry = data.pingHistory[pingNumber];
            if (!pingEntry) {
                return interaction.reply({ content: "❌ Ping case not found.", ephemeral: true });
            }
            
            // Handle acquit action directly (no modal needed)
            if (action === 'acquit') {
                return handleAcquit(client, interaction, pingNumber, pingEntry, data);
            }
            
            // For mute, ban, modban - show modal for duration and reason
            const modal = new ModalBuilder()
                .setCustomId(`ping_modal_${action}_${pingNumber}`)
                .setTitle(`${action === 'modban' ? 'Modban' : action.charAt(0).toUpperCase() + action.slice(1)} - Case #${pingNumber}`);
            
            // Duration input (not needed for modban)
            if (action !== 'modban') {
                const durationInput = new TextInputBuilder()
                    .setCustomId('duration')
                    .setLabel('Duration (e.g., 1d, 3m, 4w, 3s)')
                    .setStyle(TextInputStyle.Short)
                    .setPlaceholder('Optional - leave empty for permanent')
                    .setRequired(false);
                
                const durationRow = new ActionRowBuilder().addComponents(durationInput);
                modal.addComponents(durationRow);
            }
            
            // Reason input
            const reasonInput = new TextInputBuilder()
                .setCustomId('reason')
                .setLabel('Reason')
                .setStyle(TextInputStyle.Paragraph)
                .setPlaceholder('Enter the reason for this action')
                .setRequired(true);
            
            const reasonRow = ActionRowBuilder().addComponents(reasonInput);
            modal.addComponents(reasonRow);
            
            return interaction.showModal(modal);
        }
    }
    
    // Handle modal submissions
    if (interaction.isModalSubmit()) {
        const customId = interaction.customId;
        
        if (customId.startsWith('ping_modal_')) {
            const parts = customId.split('_');
            const action = parts[2]; // mute, ban, modban
            const pingNumber = parseInt(parts[3]);
            
            const duration = interaction.fields.getTextInputValue('duration');
            const reason = interaction.fields.getTextInputValue('reason') || 'No reason provided';
            
            const data = db.getData();
            const pingEntry = data.pingHistory[pingNumber];
            
            if (!pingEntry) {
                return interaction.reply({ content: "❌ Ping case not found.", ephemeral: true });
            }
            
            // Execute the action
            return handlePingAction(client, interaction, action, pingNumber, pingEntry, data, duration, reason);
        }
    }

    if (!interaction.isChatInputCommand()) return;

    try {

        const data = db.getData();
        if (!data.admins) data.admins = [];

        // if a modular handler exists, delegate to it and exit early
        if (commandHandlers[interaction.commandName]) {
return commandHandlers[interaction.commandName]({ client, interaction, OWNER_ID, data, serverConfig });
        }

        /* ================= ADDUSER ================= */

        if (interaction.commandName === "adduser") {
            // Check admin/owner + Manage Server permission
            const permCheck = checkAdminPermission(interaction, OWNER_ID, data.admins);
            if (!permCheck.authorized) {
                return interaction.reply(permCheck.reply);
            }

            const user = interaction.options.getUser("user");

            if (!user)
                return interaction.reply({
                    content: "No user provided.",
                    ephemeral: true
                });

            if (data.admins.includes(user.id))
                return interaction.reply({
                    content: "User already admin.",
                    ephemeral: true
                });

            data.admins.push(user.id);
            db.saveData(data);

            return interaction.reply({
                content: `✅ ${user.tag} added as admin.`,
                ephemeral: true
            });
        }

        /* ================= REMOVEUSER ================= */

        if (interaction.commandName === "removeuser") {
            // Check admin/owner + Manage Server permission
            const permCheck = checkAdminPermission(interaction, OWNER_ID, data.admins);
            if (!permCheck.authorized) {
                return interaction.reply(permCheck.reply);
            }

            const user = interaction.options.getUser("user");

            if (!data.admins.includes(user.id))
                return interaction.reply({
                    content: "User is not an admin.",
                    ephemeral: true
                });

            data.admins = data.admins.filter(id => id !== user.id);
            db.saveData(data);

            return interaction.reply({
                content: `❌ ${user.tag} removed from admins.`,
                ephemeral: true
            });
        }

        /* ================= INVITE ================= */

        if (interaction.commandName === "invite") {
            // Check admin/owner + Manage Server permission
            const permCheckInvite = checkAdminPermission(interaction, OWNER_ID, data.admins);
            if (!permCheckInvite.authorized) {
                return interaction.reply(permCheckInvite.reply);
            }

            return interaction.reply({
                content: "Invite system not implemented yet.",
                ephemeral: true
            });
        }

        /* ================ TOGGLE AUTOLEAVE =============== */
        if (interaction.commandName === "toggleautoleave") {
            // Check admin/owner + Manage Server permission
            const permCheck = checkAdminPermission(interaction, OWNER_ID, data.admins);
            if (!permCheck.authorized) {
                return interaction.reply(permCheck.reply);
            }

            // flip the flag
            serverConfig.autoLeave = !serverConfig.autoLeave;
            // ensure approvedGuilds exists
            if (!Array.isArray(serverConfig.approvedGuilds)) serverConfig.approvedGuilds = [];

            // persist to file
            const configPath = path.join(__dirname, "../data/server.json");
            fs.writeFileSync(configPath, JSON.stringify(serverConfig, null, 4));

            return interaction.reply({
                content: `Auto‑leave is now **${serverConfig.autoLeave ? "enabled" : "disabled"}**.`,
                ephemeral: true
            });
        }

        /* ================= BAN COMMAND ================= */
        if (interaction.commandName === "ban") {
            // Check admin/owner + Manage Server permission
            const permCheck = checkAdminPermission(interaction, OWNER_ID, data.admins);
            if (!permCheck.authorized) {
                return interaction.reply(permCheck.reply);
            }

            const target = interaction.options.getUser('user');
            const timeText = interaction.options.getString('time');
            const reason = interaction.options.getString('reason') || 'No reason provided';

            if (!target) {
                return interaction.reply({ content: 'You must specify a user.', ephemeral: true });
            }

            try {
                const guild = interaction.guild || await interaction.client.guilds.fetch(interaction.guildId);
                const member = await guild.members.fetch(target.id).catch(() => null);
                if (!member) {
                    return interaction.reply({ content: 'Could not find that member in the guild.', ephemeral: true });
                }

                // perform ban
                await member.ban({ reason });

                // schedule unban if time specified and valid
                const durationMs = parseDuration(timeText);
                if (durationMs) {
                    setTimeout(async () => {
                        try {
                            await guild.bans.remove(target.id).catch(() => {});
                        } catch {}
                    }, durationMs);
                }

                await interaction.reply({
                    content: `✅ Banned ${target.tag}${durationMs ? ` for ${timeText}` : ''}.`,
                    ephemeral: true
                });
            } catch (err) {
                console.error(err);
                return interaction.reply({ content: '❌ Failed to ban user: ' + err.message, ephemeral: true });
            }
        }


        /* ================= ROLE (add/remove) ================= */

        if (interaction.commandName === "role") {
            // Check admin/owner + Manage Server permission
            const permCheck = checkAdminPermission(interaction, OWNER_ID, data.admins);
            if (!permCheck.authorized) {
                return interaction.reply(permCheck.reply);
            }

            const sub = interaction.options.getSubcommand(); // 'add' or 'remove'

            const user = interaction.options.getUser('user');
            const role = interaction.options.getRole('role');

            if (!user || !role)
                return interaction.reply({ content: 'Missing user or role.', ephemeral: true });

            try {
                const guild = interaction.guild || await interaction.client.guilds.fetch(interaction.guildId);
                const member = await guild.members.fetch(user.id).catch(() => null);
                const targetRole = await guild.roles.fetch(role.id).catch(() => null);

                if (!member || !targetRole)
                    return interaction.reply({ content: 'Could not fetch member or role.', ephemeral: true });

                // Check bot permissions
                if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles))
                    return interaction.reply({ content: "Bot lacks Manage Roles permission.", ephemeral: true });

                // Check role hierarchy
                if (guild.members.me.roles.highest.position <= targetRole.position)
                    return interaction.reply({ content: "Bot role must be higher than the target role.", ephemeral: true });

                if (sub === 'add') {
                    await member.roles.add(targetRole, `Role added by ${interaction.user.tag}`);
                    return interaction.reply({ content: `✅ Added ${targetRole.name} to ${user.tag}.`, ephemeral: true });
                }

                if (sub === 'remove') {
                    await member.roles.remove(targetRole, `Role removed by ${interaction.user.tag}`);
                    return interaction.reply({ content: `✅ Removed ${targetRole.name} from ${user.tag}.`, ephemeral: true });
                }

                return interaction.reply({ content: 'Unknown subcommand.', ephemeral: true });

            } catch (err) {
                console.error(err);
                return interaction.reply({ content: '❌ Error managing role: ' + err.message, ephemeral: true });
            }
        }

    } catch (err) {
        console.error(err);

        if (!interaction.replied) {
            await interaction.reply({
                content: "❌ Error occurred.",
                ephemeral: true
            });
        }
    }
};

// Helper function to handle acquit action
async function handleAcquit(client, interaction, pingNumber, pingEntry, data) {
    try {
        const guild = await client.guilds.fetch(pingEntry.guildId);
        const member = await guild.members.fetch(pingEntry.userId).catch(() => null);
        
        if (member) {
            await member.timeout(null).catch(() => {});
        }
        await guild.bans.remove(pingEntry.userId).catch(() => {});
        
        // Mark as resolved
        data.pingHistory[pingNumber].resolved = true;
        data.lastSolved = { pingNumber: pingNumber, admin: interaction.user.tag };
        db.saveData(data);
        
        // Notify the user
        await interaction.reply({
            content: `✅ **Case #${pingNumber}** has been acquitted. User has been unmuted and unbanned.`,
            ephemeral: false
        });
        
        // Notify other admins
        for (const adminId of data.admins) {
            if (adminId === interaction.user.id) continue;
            try {
                const adminUser = await client.users.fetch(adminId);
                await adminUser.send({
                    content: `✅ **Case #${pingNumber}** has been acquitted by **${interaction.user.tag}**.`
                });
            } catch {}
        }
        
        // Notify the server channel
        try {
            const channel = await client.channels.fetch(pingEntry.channelId);
            await channel.send({
                content: `⚖️ **Case #${pingNumber}** has been acquitted by **${interaction.user.tag}**.`,
                allowedMentions: { parse: [] }
            });
        } catch {}
        
    } catch (err) {
        console.error(err);
        await interaction.reply({ content: `❌ Failed to acquit: ${err.message}`, ephemeral: true });
    }
}

// Helper function to handle mute/ban/modban actions
async function handlePingAction(client, interaction, action, pingNumber, pingEntry, data, duration, reason) {
    try {
        const guild = await client.guilds.fetch(pingEntry.guildId);
        const member = await guild.members.fetch(pingEntry.userId);
        
        let actionName = "";
        
        if (action === 'mute') {
            const durationMs = parseDuration(duration);
            if (durationMs) {
                await member.timeout(durationMs, reason);
                actionName = "muted";
            } else {
                // If no duration specified, use default 1 hour
                await member.timeout(3600000, reason);
                actionName = "muted (1h default)";
            }
        } else if (action === 'ban') {
            await member.ban({ reason });
            actionName = "banned";
        } else if (action === 'modban') {
            await member.ban({ deleteMessageSeconds: 86400, reason });
            actionName = "banned and messages deleted";
        }
        
        // Mark as resolved
        data.pingHistory[pingNumber].resolved = true;
        data.lastSolved = { pingNumber: pingNumber, admin: interaction.user.tag };
        db.saveData(data);
        
        // Confirm to the admin
        await interaction.reply({
            content: `✅ **Case #${pingNumber}** - User has been **${actionName}**.\n📝 Reason: ${reason}${duration ? `\n⏱️ Duration: ${duration}` : ''}`,
            ephemeral: false
        });
        
        // Notify other admins
        for (const adminId of data.admins) {
            if (adminId === interaction.user.id) continue;
            try {
                const adminUser = await client.users.fetch(adminId);
                await adminUser.send({
                    content: `🔨 **Case #${pingNumber}** - User **${member.user.tag}** has been **${actionName}** by **${interaction.user.tag}**.\n📝 Reason: ${reason}`
                });
            } catch {}
        }
        
        // Notify the server channel
        try {
            const channel = await client.channels.fetch(pingEntry.channelId);
            await channel.send({
                content: `⚖️ **Case #${pingNumber}** resolved - **${member.user.tag}** has been **${actionName}**.\n🛡️ Moderator: ${interaction.user.tag}\n📝 Reason: ${reason}`,
                allowedMentions: { parse: [] }
            });
        } catch {}
        
    } catch (err) {
        console.error(err);
        await interaction.reply({ content: `❌ Failed to take action: ${err.message}`, ephemeral: true });
    }
}
