let token = 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3NTQwMTI4NTMsImlkIjoiZTY5YzlhNTctNWY0Yi00NWI2LTkwMmQtN2M3NzJlYWY4NGE1IiwicmlkIjoiNzk0ZjgzOWQtMzc5Yi00M2Y3LThmZGYtOWIzMDJjOWY4NGRmIn0.RltzLt59MnZ6zYUP_UK2xBU1B4E19EJZwJwZdUEQ2V5CMg56Ae_gcorTEiteK87Rgr5WW999FJZIMIEo8_O5Bw'
let url = 'libsql://soccerdata-hestiaec7.aws-ap-northeast-1.turso.io'

import { createClient } from "@libsql/client";
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { parse } from 'csv-parse/sync';

const client = createClient({
  url: "file:local.db",
  authToken: token,
});

const getType = (value) => {
    const textTypes = ['league', 'season', 'team', 'player', 'nation', 'pos', 'age',"from","to","country"]
    if (textTypes.includes(value)) {
        return 'TEXT';
    } else {
        return 'REAL';
    }
}
async function loadCSVAndInsert(filePath) {
    const rl = readline.createInterface({
        input: fs.createReadStream(filePath),
        crlfDelay: Infinity
    });
    const filename = path.basename(filePath, '.csv');

    let columns = [];
    let rows = [];

    const fileContent = fs.readFileSync(filePath, 'utf-8');
    const records = parse(fileContent, {
        columns: true,
        skip_empty_lines: true
    });

    columns = Object.keys(records[0]);
    rows = records.map(record => columns.map(col => record[col]));
    await client.execute(`DROP TABLE IF EXISTS ${filename}`);
    await client.execute(`CREATE TABLE IF NOT EXISTS ${filename} (id INTEGER PRIMARY KEY AUTOINCREMENT, ${columns.map(text => `"${text}" ${getType(text)}`).join(', ')})`);
    const chunkSize = 5000;
    for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        console.log(`Inserting rows ${i} to ${i + chunk.length - 1}...`);
        await client.batch(
            chunk.map((row, index) => {
                return {
                sql: `INSERT INTO ${filename} (${columns.map(text => `"${text}"`).join(',')}) VALUES (${columns.map(() => '?').join(',')})`,
                args: row
            }}),
        );
        console.log(`Inserted rows ${i} to ${i + chunk.length - 1}`);
    }
}

const csvPath = path.resolve('elo_history_recent.csv');
await client.execute('CREATE TABLE IF NOT EXISTS elo (id INTEGER PRIMARY KEY AUTOINCREMENT, "team" TEXT, "from" TEXT, "country" TEXT, "rank" REAL, "level" INTEGER, "elo" REAL, "to" TEXT, "league" TEXT)');
const files = [
    'player_defense.csv',
    'player_goal_shot_creation.csv',
    'player_keeper.csv',
    'player_keeper_adv.csv',
    'player_misc.csv',
    'player_passing.csv',
    'player_shooting.csv',
    'player_passing_types.csv',
    'player_playing_time.csv',
    'player_possession.csv',
    'player_standard.csv'
]

files.map(async file => {
    const filePath = path.resolve(file);
    console.log(`Processing file: ${filePath}`);
    await loadCSVAndInsert(filePath).then(() => {
        console.log('CSV import complete.');
    }).catch(err => {
        console.error('Error importing CSV:', err);
    });
})

loadCSVAndInsert(csvPath).then(() => {
    console.log('CSV import complete.');
}).catch(err => {
    console.error('Error importing CSV:', err);
});