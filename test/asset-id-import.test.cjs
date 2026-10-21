'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
    appendPlaybackSpeedSuffix,
    extractRobloxAssetEntries,
    extractRobloxAssetIds,
    splitPlaybackSpeedFromName,
} = require('../public/asset-id-import.js');

test('reads asset IDs from plain text and asset URLs', () => {
    assert.deepEqual(extractRobloxAssetIds('123456\nrbxassetid://789012'), ['123456', '789012']);
});

test('reads asset IDs followed by names and descriptions', () => {
    assert.deepEqual(extractRobloxAssetIds(`
        77533933904801 - DJ Coba Coba
        84272432192031 - DJ Mejikuhibinui
        118390472006859 - DJ party shaker
        90145710334449 - dj lu mampu ga bos
        96077163288111 - dj jika tidak hari ini
        16662832435 - dj pusing palak barbie
        109025172796477 - dj galaxy
        112443233864493 - dj wale babu
        106291412410472 - dj kangen banget
        99275097706406 - dj mati aku di kejar cinta
        111530724718992 - dj pargoy cenat cenut
        105935548669522 - dj funkot stesu stesu
        127548536837903 - dj funkot velocity
        76319653516761 - dj mantap
    `), [
        '77533933904801',
        '84272432192031',
        '118390472006859',
        '90145710334449',
        '96077163288111',
        '16662832435',
        '109025172796477',
        '112443233864493',
        '106291412410472',
        '99275097706406',
        '111530724718992',
        '105935548669522',
        '127548536837903',
        '76319653516761',
    ]);
});

test('reads numbered lists of asset IDs followed by descriptions', () => {
    assert.deepEqual(extractRobloxAssetIds(`
        1. 85427648559465 - dj phut hon
        71524249419499 - dj baile funk 10
        74810971700392 - dj madu dan garam
        108298274142964 - dj sound horeg prindavan
        75732729256441 - dj india
        127620210026197 - dj sayang culik aku dong
        85857435480264 - dj khalayan tingkat tinggi
        116255319981650 - DJ Jamilah Aisyah
        104207837699519 - DJ Tabole bale
        2. 77533933904801 - DJ Coba Coba
        84272432192031 - DJ Mejikuhibinui
        118390472006859 - DJ party shaker
        90145710334449 - dj lu mampu ga bos
        96077163288111 - dj jika tidak hari ini
        16662832435 - dj pusing palak barbie
        109025172796477 - dj galaxy
        112443233864493 - dj wale babu
        106291412410472 - dj kangen banget
    `), [
        '85427648559465',
        '71524249419499',
        '74810971700392',
        '108298274142964',
        '75732729256441',
        '127620210026197',
        '85857435480264',
        '116255319981650',
        '104207837699519',
        '77533933904801',
        '84272432192031',
        '118390472006859',
        '90145710334449',
        '96077163288111',
        '16662832435',
        '109025172796477',
        '112443233864493',
        '106291412410472',
    ]);
});

test('reads markdown-style name, pipe, and backtick ID rows', () => {
    assert.deepEqual(extractRobloxAssetIds(`
        Dozyy - Tdyy THE SYMPHONE | \`75020969108533\`
        Dozyy - Dans ft Ara W Partyy | \`125617265218361\`
        Dozyy - Kyy4SL I Kenangan |\`129487589946104\`
        Dozyy - Kyy4SL I Flying High | \`115679065334956\`
        Dozyy - UN BREAK MY HEART | \`132288457199367\`
        Dozyy - BEAUTY AND BEAT | \`86817596647964\`
        Dozyy - ADA DENGAN REMIX | \`107561825007967\`
        Dozyy - BREAK REMIX | \`123625778831657 \`
        Dozyy - Tdyy I Gemu Fa Mi Ree | \`113117101442529\`
    `), [
        '75020969108533',
        '125617265218361',
        '129487589946104',
        '115679065334956',
        '132288457199367',
        '86817596647964',
        '107561825007967',
        '123625778831657',
        '113117101442529',
    ]);
});

test('reads IDs before descriptions with optional backticks', () => {
    assert.deepEqual(extractRobloxAssetIds(`
        75020969108533 - Dozyy - Tdyy THE SYMPHONE
        \`125617265218361\` - Dozyy - Dans ft Ara W Partyy
        rbxassetid://129487589946104 - Dozyy - Kyy4SL I Kenangan
    `), [
        '75020969108533',
        '125617265218361',
        '129487589946104',
    ]);
});

test('reads named ID pairs and removes unrelated text', () => {
    assert.deepEqual(extractRobloxAssetIds('"Track name", 123456\nnot an asset'), ['123456']);
});

test('reads IDs from named Luau list entries', () => {
    assert.deepEqual(extractRobloxAssetIds(`
        { "Gunz - Lawan Arus Speed 040", 107996315624826 },
        { "Pooh Shiesty - Back In Blood Speed 040", 91167363218420 },
        { "Kodak Black - Super Gremlin Speed 040", 125894605382918 },
    `), ['107996315624826', '91167363218420', '125894605382918']);
});

test('preserves names from named Luau list entries', () => {
    assert.deepEqual(extractRobloxAssetEntries(`
        { "Gunz - Lawan Arus Speed 040", 107996315624826 },
        { "Pooh Shiesty - Back In Blood Speed 040", 91167363218420 },
        { "Kodak Black - Super Gremlin Speed 040", 125894605382918 },
    `), [
        { assetId: '107996315624826', name: 'Gunz - Lawan Arus Speed 040', publishName: 'Gunz - Lawan Arus', playbackSpeed: 0.4 },
        { assetId: '91167363218420', name: 'Pooh Shiesty - Back In Blood Speed 040', publishName: 'Pooh Shiesty - Back In Blood', playbackSpeed: 0.4 },
        { assetId: '125894605382918', name: 'Kodak Black - Super Gremlin Speed 040', publishName: 'Kodak Black - Super Gremlin', playbackSpeed: 0.4 },
    ]);
});

test('imports named Luau rows with an optional third-column status value', () => {
    const rows = `
        return {
            Dances = {
                {"2pa2", 130077624775610, "OLD"},
                {"Allow Sleep Vibe", 124503154363488, "OLD"},
                {"Arms Up", 108974657956144, "OLD"},
                {"Arms Wave", 96570701665653, "OLD"},
            }
        }
    `;

    assert.deepEqual(extractRobloxAssetEntries(rows), [
        { assetId: '130077624775610', name: '2pa2', publishName: '2pa2', playbackSpeed: undefined },
        { assetId: '124503154363488', name: 'Allow Sleep Vibe', publishName: 'Allow Sleep Vibe', playbackSpeed: undefined },
        { assetId: '108974657956144', name: 'Arms Up', publishName: 'Arms Up', playbackSpeed: undefined },
        { assetId: '96570701665653', name: 'Arms Wave', publishName: 'Arms Wave', playbackSpeed: undefined },
    ]);
    assert.deepEqual(extractRobloxAssetIds(rows), [
        '130077624775610',
        '124503154363488',
        '108974657956144',
        '96570701665653',
    ]);
});

test('imports playlist collections, follows only SoundIds, and applies track metadata to every part', () => {
    const playlist = `
        local M = {}
        M.Collections = {
            {
                name = "Playlist 1",
                image = "rbxassetid://105553763321064", -- playlist cover
                tracks = {
                    {
                        SongName = "Epic 20 Minute Mix",
                        SoundIds = {
                            "rbxassetid://111111111111", -- Part 1
                            "rbxassetid://222222222222", -- Part 2
                        },
                        ImageId = "rbxassetid://105553763321064",
                        PlaybackSpeed = 0.47,
                    },
                }
            },
            {
                name = "Playlist 3",
                image = "rbxassetid://105553763321064",
                tracks = {
                    {
                        SongName = "FUNK PRISCURO",
                        SoundId = "rbxassetid://86226885334711",
                        ImageId = "rbxassetid://105553763321064",
                        PlaybackSpeed = 1.0,
                    },
                    {
                        SoundId = "rbxassetid://98051458579547",
                        ImageId = "rbxassetid://105553763321064",
                        PlaybackSpeed = 0.8,
                    },
                }
            },
        }
        return M
    `;

    assert.deepEqual(extractRobloxAssetIds(playlist), [
        '111111111111',
        '222222222222',
        '86226885334711',
        '98051458579547',
    ]);
    assert.deepEqual(extractRobloxAssetEntries(playlist), [
        {
            assetId: '111111111111',
            name: 'Epic 20 Minute Mix [PlaybackSpeed 0.47] Part 1',
            publishName: 'Epic 20 Minute Mix',
            playbackSpeed: 0.47,
            collectionName: 'Playlist 1',
            collectionImageId: '105553763321064',
            collectionTrackImageId: '105553763321064',
            collectionTrackName: 'Epic 20 Minute Mix',
            collectionTrackKey: '1:1',
            collectionPartIndex: 1,
            collectionPartCount: 2,
        },
        {
            assetId: '222222222222',
            name: 'Epic 20 Minute Mix [PlaybackSpeed 0.47] Part 2',
            publishName: 'Epic 20 Minute Mix',
            playbackSpeed: 0.47,
            collectionName: 'Playlist 1',
            collectionImageId: '105553763321064',
            collectionTrackImageId: '105553763321064',
            collectionTrackName: 'Epic 20 Minute Mix',
            collectionTrackKey: '1:1',
            collectionPartIndex: 2,
            collectionPartCount: 2,
        },
        {
            assetId: '86226885334711',
            name: 'FUNK PRISCURO [PlaybackSpeed 1.0]',
            publishName: 'FUNK PRISCURO',
            playbackSpeed: 1,
            collectionName: 'Playlist 3',
            collectionImageId: '105553763321064',
            collectionTrackImageId: '105553763321064',
            collectionTrackName: 'FUNK PRISCURO',
            collectionTrackKey: '2:1',
            collectionPartIndex: 1,
            collectionPartCount: 1,
        },
        {
            assetId: '98051458579547',
            name: undefined,
            publishName: undefined,
            playbackSpeed: 0.8,
            collectionName: 'Playlist 3',
            collectionImageId: '105553763321064',
            collectionTrackImageId: '105553763321064',
            collectionTrackName: '',
            collectionTrackKey: '2:2',
            collectionPartIndex: 1,
            collectionPartCount: 1,
        },
    ]);
});

test('uses PlaybackSpeed filename suffixes for download and strips them for publishing', () => {
    assert.equal(appendPlaybackSpeedSuffix('Original Roblox title.ogg', 0.47), 'Original Roblox title [PlaybackSpeed 0.47].ogg');
    assert.equal(appendPlaybackSpeedSuffix('FUNK PRISCURO.ogg', 1), 'FUNK PRISCURO [PlaybackSpeed 1.0].ogg');
    assert.equal(appendPlaybackSpeedSuffix('Track [PlaybackSpeed 0.47].ogg', 0.47), 'Track [PlaybackSpeed 0.47].ogg');
    assert.deepEqual(splitPlaybackSpeedFromName('FUNK PRISCURO [PlaybackSpeed 1.0] Part 2'), {
        publishName: 'FUNK PRISCURO',
        playbackSpeed: 1,
    });
});

test('preserves long numeric sound IDs in Luau collections without rounding', () => {
    const source = 'local M = {}; M.Collections = {{ name = "Large IDs", tracks = {{ SoundId = 12345678901234567890, PlaybackSpeed = 1.0 }} }}';
    assert.deepEqual(extractRobloxAssetIds(source), ['12345678901234567890']);
    assert.equal(extractRobloxAssetEntries(source)[0].playbackSpeed, 1);
});

test('preserves names from JSON asset records and handles escaped quotes', () => {
    assert.deepEqual(extractRobloxAssetEntries(`[
        {"name":"Track \\"Remix\\"","assetId":"116728184345202"},
        {"title":"Another track","soundId":"rbxassetid://987654321"}
    ]`), [
        { assetId: '116728184345202', name: 'Track "Remix"', publishName: 'Track "Remix"', playbackSpeed: undefined },
        { assetId: '987654321', name: 'Another track', publishName: 'Another track', playbackSpeed: undefined },
    ]);
});

test('converts three-digit Speed suffixes into playback speed without changing the filename name', () => {
    assert.deepEqual(extractRobloxAssetEntries('{"Don Toliver - Donny Darko Speed 125", 128455369309040}'), [
        {
            assetId: '128455369309040',
            name: 'Don Toliver - Donny Darko Speed 125',
            publishName: 'Don Toliver - Donny Darko',
            playbackSpeed: 1.25,
        },
    ]);
});

test('uses SoundId and ignores sibling ImageId and PlaybackSpeed fields', () => {
    const source = `
        {
            SongName = "Track",
            SoundId = "rbxassetid://116728184345202",
            ImageId = "rbxassetid://124311699001255",
            PlaybackSpeed = 0.43,
        }
    `;

    assert.deepEqual(extractRobloxAssetIds(source), ['116728184345202']);
});

test('keeps plain IDs entered before an imported Lua table', () => {
    assert.deepEqual(extractRobloxAssetIds(`
        111111
        return {
            SoundId = "rbxassetid://116728184345202",
            ImageId = "124311699001255",
        }
    `), ['111111', '116728184345202']);
});

test('supports Luau AssetId fields and plain ID arrays', () => {
    assert.deepEqual(extractRobloxAssetIds('return { { AssetId = 345678 }, { AssetId = "rbxassetid://456789" } }'), [
        '345678',
        '456789',
    ]);
    assert.deepEqual(extractRobloxAssetIds('return { 567890, 678901 }'), ['567890', '678901']);
});

test('supports JSON entries and keeps long numeric IDs as strings', () => {
    assert.deepEqual(extractRobloxAssetIds('[{"assetId":"116728184345202"},{"id":"987654"}]'), [
        '116728184345202',
        '987654',
    ]);
});

test('reads nested JSON fields, CSV-style named IDs, and Roblox URLs', () => {
    assert.deepEqual(extractRobloxAssetIds(JSON.stringify({
        tracks: [{ details: { soundId: 'rbxassetid://116728184345202', duration: 30 } }],
    })), ['116728184345202']);
    assert.deepEqual(extractRobloxAssetIds('"Main theme", 123456789\nhttps://www.roblox.com/library/987654321'), [
        '123456789',
        '987654321',
    ]);
});

test('reads XML and Luau asset fields without collecting unrelated numbers', () => {
    assert.deepEqual(extractRobloxAssetIds(`
        <Item><Properties><Content name="SoundId"><url>rbxassetid://116728184345202</url></Content></Properties></Item>
        local delay = 5
    `), ['116728184345202']);
    assert.deepEqual(extractRobloxAssetIds('local item = { AnimationId = "rbxassetid://456789", Speed = 0.5 }'), [
        '456789',
    ]);
});

test('does not interpret ordinary Lua numbers as asset IDs', () => {
    assert.deepEqual(extractRobloxAssetIds('local delay = 5\nprint(delay)\nreturn game:GetService("Workspace")'), []);
    assert.deepEqual(extractRobloxAssetIds('local id = 2024\nprint(id)'), []);
});
