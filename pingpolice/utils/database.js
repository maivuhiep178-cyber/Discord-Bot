// simple JSON-backed storage stub
const fs = require('fs');
const path = require('path');
const dataPath = path.join(__dirname, '../data/ping.json');

function ensure() {
    if (!fs.existsSync(dataPath)) {
        fs.writeFileSync(dataPath, JSON.stringify({ pingCount: 0, admins: [] }, null, 4));
    }
}

module.exports = {
    getData() {
        ensure();
        return JSON.parse(fs.readFileSync(dataPath));
    },
    saveData(d) {
        fs.writeFileSync(dataPath, JSON.stringify(d, null, 4));
    }
};
