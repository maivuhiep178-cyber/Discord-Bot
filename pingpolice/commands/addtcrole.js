// commands/addtcrole.js
// Add a role to the toxic filter exempt list

const fs = require("fs");
const path = require("path");

// Collection of clean dark jokes (fun but within limits)
const darkJokes = [
    "I'd explain the role hierarchy to you, but I left my instructions in the coffin... along with my patience. 🪦",
    "Well, aren't you ambitious! Trying to exempt a role higher than yours? That's bold... almost as bold as wearing white to a funeral. 👀",
    "Ah, a power struggle! Let me stop you there. I'm not saying you're overreaching, but even the grim reaper has boundaries. 💀",
    "Nice try, chief! You can't add a role above yourself. That's like trying to vote yourself off the island... wait, actually, that might work. 🤔",
    "You know what they say about great minds? They try to exempt roles above their paygrade. And then they get reminded who's boss. 🎭",
    "That's a bold strategy, Cotton. Let's see if the role hierarchy agrees with you... spoiler: it won't. 😏",
    "I'd love to see you try, but my role check says 'nope'. Like that time I told my psychiatrist I was hearing voices... he said I don't have a psychiatrist. 😐",
    "Attempting to exceed your authority? That's like bringing a spoon to a sword fight. Cute, but ineffective. ⚔️",
    "You know what's fun? Dark jokes. You know what's not fun? Trying to bypass role hierarchy. Pick one. 🎯",
    "Well, someone's feeling powerful! Let me crush that dream gently... actually, not that gently. Nice try though! 🌟"
];

module.exports = {
    register: {
        name: 'addtcrole',
        description: 'Add a role to the toxic filter exempt list',
        options: [
            {
                name: 'role',
                description: 'The role to exempt from toxic filter',
                type: 8, // ROLE
                required: true
            }
        ]
    },

    async execute({ interaction, OWNER_ID, data }) {
        // Check 1: Bot Owner
        const isOwner = interaction.user.id === OWNER_ID;
        
        // Check 2: Database Admin
        const isDbAdmin = data.admins && data.admins.includes(interaction.user.id);
        
        // Check 3: Discord Server Permission (Administrator or Manage Server)
        const member = await interaction.guild.members.fetch(interaction.user.id);
        const hasDiscordAdminPerms = member.permissions.has('Administrator') || member.permissions.has('ManageGuild');
        
        // Combine all checks
        const isAuthorized = isOwner || isDbAdmin || hasDiscordAdminPerms;
        
        if (!isAuthorized) {
            // Build detailed error message
            let errorMessage = "❌ **Access Denied!**\n\nYou don't have permission to use this command.\n\n";
            errorMessage += "**Requirements (any one):**\n";
            errorMessage += "• 🔹 Be the bot owner\n";
            errorMessage += "• 🔹 Be a registered admin in the bot\n";
            errorMessage += "• 🔹 Have Administrator or Manage Server permission in this Discord server\n";
            
            return interaction.reply({
                content: errorMessage,
                ephemeral: true
            });
        }

        const role = interaction.options.getRole('role');
        
        // Get the guild and member to check role hierarchy
        const guild = interaction.guild;
        const memberFetched = await guild.members.fetch(interaction.user.id);
        
        // Get user's highest role
        const userHighestRole = memberFetched.roles.highest;
        
        // Check if the target role is higher than or equal to the user's highest role
        if (role.position >= userHighestRole.position) {
            // Select a random dark joke
            const randomJoke = darkJokes[Math.floor(Math.random() * darkJokes.length)];
            
            return interaction.reply({
                content: `🎭 **Nice try!** ${randomJoke}\n\n💡 You can only exempt roles that are **below** your highest role.`,
                ephemeral: true
            });
        }
        
        // Load toxic words config
        const toxicConfigPath = path.join(__dirname, "../utils/toxicWords.json");
        const toxicConfig = JSON.parse(fs.readFileSync(toxicConfigPath, 'utf8'));

        // Initialize exemptRoles array if not exists
        if (!Array.isArray(toxicConfig.exemptRoles)) {
            toxicConfig.exemptRoles = [];
        }

        // Get all roles higher than or equal to the target role (including the target role itself)
        // This ensures that users with any role >= the exempt role will also be exempt
        const guildRoles = guild.roles.cache;
        const rolesToExempt = guildRoles
            .filter(r => r.position >= role.position)
            .map(r => r.id);

        // Check which roles are already exempt vs not exempt
        const rolesAlreadyExempt = rolesToExempt.filter(roleId => toxicConfig.exemptRoles.includes(roleId));
        const rolesNotExempt = rolesToExempt.filter(roleId => !toxicConfig.exemptRoles.includes(roleId));

        // Toggle behavior: if majority are already exempt, remove them; otherwise add them
        const isRemoving = rolesAlreadyExempt.length >= rolesNotExempt.length;

        if (isRemoving) {
            // Remove roles from exempt list
            if (rolesAlreadyExempt.length === 0) {
                return interaction.reply({
                    content: `ℹ️ No roles at or above **${role.name}** are currently in the exempt list.`,
                    ephemeral: true
                });
            }

            // Filter out the roles to remove
            toxicConfig.exemptRoles = toxicConfig.exemptRoles.filter(
                roleId => !rolesAlreadyExempt.includes(roleId)
            );

            // Save to file
            fs.writeFileSync(toxicConfigPath, JSON.stringify(toxicConfig, null, 4));

            // Get role names for the response
            const removedRoleNames = rolesAlreadyExempt.map(id => guildRoles.get(id)?.name).filter(Boolean);

            return interaction.reply({
                content: `❌ Removed **${removedRoleNames.length}** role(s) from the toxic filter exempt list:\n${removedRoleNames.map(name => `• ${name}`).join("\n")}`,
                ephemeral: true
            });
        } else {
            // Add roles to exempt list
            if (rolesNotExempt.length === 0) {
                const roleNames = rolesToExempt.map(id => guildRoles.get(id)?.name).filter(Boolean).join(", ");
                return interaction.reply({
                    content: `ℹ️ All roles at or above **${role.name}** are already in the exempt list.\n\nAlready exempt: ${roleNames}`,
                    ephemeral: true
                });
            }

            // Add all new roles to exempt list
            toxicConfig.exemptRoles.push(...rolesNotExempt);

            // Save to file
            fs.writeFileSync(toxicConfigPath, JSON.stringify(toxicConfig, null, 4));

            // Get role names for the response
            const addedRoleNames = rolesNotExempt.map(id => guildRoles.get(id)?.name).filter(Boolean);

            return interaction.reply({
                content: `✅ Added **${addedRoleNames.length}** role(s) to the toxic filter exempt list:\n${addedRoleNames.map(name => `• ${name}`).join("\n")}`,
                ephemeral: true
            });
        }
    }
};
