// commands/reset.js
// Reset bot data - owner only command

const db = require("../utils/database");

module.exports = {
    register: {
        name: 'reset',
        description: 'Reset bot data (owner only)',
    },

    async execute({ client, interaction, OWNER_ID, data }) {
        // Check if user is owner
        if (interaction.user.id !== OWNER_ID) {
            return interaction.reply({
                content: "❌ Only the bot owner can use this command.",
                ephemeral: true
            });
        }

        try {
            // Get current data
            const currentData = db.getData();
            
            // Store admins, pingRoles, triggers (keep these)
            const admins = currentData.admins || [];
            const pingRoles = currentData.pingRoles || [];
            const triggers = currentData.triggers || [];
            
            // Reset data
            const resetData = {
                pingCount: 0,
                lastSolved: {
                    pingNumber: 0,
                    admin: ""
                },
                admins: admins,
                pingRoles: pingRoles,
                pingHistory: {},
                triggers: triggers
            };
            
            // Save the reset data
            db.saveData(resetData);
            
            console.log(`[RESET] Bot data reset by ${interaction.user.tag}`);
            
            return interaction.reply({
                content: "✅ **Bot data has been reset!**\n\n" +
                        "📊 Reset data:\n" +
                        "• pingCount: 0\n" +
                        "• pingHistory: cleared\n" +
                        "• lastSolved: cleared\n\n" +
                        "✅ Kept data:\n" +
                        "• admins: " + (admins.length > 0 ? admins.join(', ') : 'none') + "\n" +
                        "• pingRoles: " + (pingRoles.length > 0 ? pingRoles.join(', ') : 'none') + "\n" +
                        "• triggers: " + (triggers.length > 0 ? triggers.join(', ') : 'none'),
                ephemeral: true
            });
            
        } catch (err) {
            console.error(err);
            return interaction.reply({
                content: "❌ Error resetting data: " + err.message,
                ephemeral: true
            });
        }
    }
};
