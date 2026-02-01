let prompts = [];

const project = {
    items: [],
    blocks: [],
    armor: [],
    worldgen: {
        ores: [],
        structures: []
    }
};

const sctx = document.getElementById("structurePreview").getContext("2d");

function drawStructureGrid(size=8) {
    sctx.clearRect(0,0,256,256);
    for (let x=0;x<size;x++) {
        for (let y=0;y<size;y++) {
            sctx.strokeRect(x*32, y*32, 32, 32);
        }
    }
};

function scoreRuleParse(ruleResult) {
    let score = 0;
    if (ruleResult.items.length) score += 0.3;
    if (ruleResult.blocks.length) score += 0.3;
    if (ruleResult.worldgen.ores.length) score += 0.2;
    return Math.min(score, 0.7);
};

function scoreGPTParse(gptResult) {
    let score = 0.5;
    if (gptResult.items?.length) score += 0.2;
    if (gptResult.blocks?.length) score += 0.2;
    return Math.min(score, 0.9);
};

function mergeParses(rule, gpt) {
    const ruleScore = scoreRuleParse(rule);
    const gptScore = scoreGPTParse(gpt);

    return {
        items: gptScore > ruleScore ? gpt.items : rule.items,
        blocks: gptScore > ruleScore ? gpt.blocks : rule.blocks,
        armor: gptScore > ruleScore ? gpt.armor : rule.armor,
        worldgen: gptScore > ruleScore ? gpt.worldgen : rule.worldgen
    };
};

function validateGPT(json) {
    if (!Array.isArray(json.items)) return false;
    if (!json.worldgen) return false;
    return true;
};

function generateItemModel(id, name) {
    return {
        parent: "item/generated",
        textures: {
            layer0: `${id}:item/${name}`
        }
    };
};

function generateBlockModel(id, name) {
    return {
        parent: "block/cube_all",
        textures: {
            all: `${id}:block/${name}`
        }
    };
};

function generateMultiTextureBlock(id, block) {
    return {
        parent: "block/cube",
        textures: {
            up: `${id}:block/${block.textures.top}`,
            down: `${id}:block/${block.textures.bottom}`,
            north: `${id}:block/${block.textures.side}`,
            south: `${id}:block/${block.textures.side}`,
            east: `${id}:block/${block.textures.side}`,
            west: `${id}:block/${block.textures.side}`
        }
    };
};

function generateBlockState(id, name) {
    return {
        variants: {
            "": { model: `${id}:block/${name}` }
        }
    };
};

function generateRecipe(id, item, ingredient) {
    return {
        type: "minecraft:crafting_shaped",
        pattern: [" X ", " X ", " S "],
        key: {
            X: { item: `minecraft:${ingredient}` },
            S: { item: "minecraft:stick" }
        },
        result: { item: `${id}:${item}` }
    };
};

function generateOreFeature(id, ore) {
    return {
        type: "minecraft:ore",
        config: {
            size: ore.veinSize,
            targets: [{
                target: { predicate_type: "minecraft:stone_ore_replaceables" },
                state: { Name: `${id}:${ore.block}` }
            }]
        }
    };
};

function oreConfigured(id, ore) {
    return {
        type: "minecraft:ore",
        config: {
            size: ore.veinSize,
            targets: [{
                target: { predicate_type: "minecraft:stone_ore_replaceables" },
                state: { Name: `${id}:${ore.name}` }
            }]
        }
    };
};

function orePlaced(id, ore) {
    return {
        feature: `${id}:${ore.name}`,
        placement: [
            { type:"minecraft:count", count: ore.count },
            {
                type:"minecraft:height_range",
                height:{
                    type:"minecraft:uniform",
                    min_inclusive: ore.minY,
                    max_inclusive: ore.maxY
                }
            },
            { type:"minecraft:biome" }
        ]
    };
};

function biomeJSON(b) {
    return {
        precipitation: b.downfall > 0 ? "rain" : "none",
        temperature: b.temperature,
        downfall: b.downfall,
        effects: {
            sky_color: parseInt(b.sky.slice(1),16),
            fog_color: parseInt(b.fog.slice(1),16),
            water_color: parseInt(b.water.slice(1),16),
            water_fog_color: parseInt(b.waterFog.slice(1),16)
        }
    };
};

function saveBiome() {
    project.biomes.push({
        name: biomeName.value,
        temperature: +temp.value,
        downfall: +rain.value,
        sky: sky.value,
        fog: fog.value,
        water: water.value,
        waterFog: water.value
    });
};

document.getElementById("face").addEventListener("change", e => {
    saveCurrentFace();
    loadFace(e.target.value);
});

function saveCurrentFace() {
    const face = document.getElementById("face").value;
    faceTextures[face] = getCanvasPNG();
};

function loadFace(face) {
    clearCanvas();
    if (!faceTextures[face]) return;

    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, 256, 256);
    img.src = "data:image/png;base64," + faceTextures[face];
};

function buildResourcePack(zip, id) {
    zip.file("pack.mcmeta", JSON.stringify({
        pack:{pack_format:15,description:"Generated Resource Pack"}
    },null,2));

    const modelsItem = zip.folder(`assets/${id}/models/item`);
    const modelsBlock = zip.folder(`assets/${id}/models/block`);
    const blockstates = zip.folder(`assets/${id}/blockstates`);
    const texturesItem = zip.folder(`assets/${id}/textures/item`);
    const texturesBlock = zip.folder(`assets/${id}/textures/block`);
    const lang = {};
    const faceTextures = {
        top: null,
        bottom: null,
        side: null
    };


    project.items.forEach(it => {
        modelsItem.file(`${it.name}.json`,
            JSON.stringify(generateItemModel(id, it.name),null,2));
        texturesItem.file(`${it.name}.png`, getCanvasPNG(), {base64:true});
        lang[`item.${id}.${it.name}`] = it.name.replace("_"," ");
    });

    project.blocks.forEach(b => {
        modelsBlock.file(`${b.name}.json`,
            JSON.stringify(generateBlockModel(id, b.name),null,2));
        blockstates.file(`${b.name}.json`,
            JSON.stringify(generateBlockState(id, b.name),null,2));
        texturesBlock.file(`${b.name}.png`, getCanvasPNG(), {base64:true});
        lang[`block.${id}.${b.name}`] = b.name.replace("_"," ");
    });

    zip.folder(`assets/${id}/lang`)
        .file("en_us.json", JSON.stringify(lang,null,2));
    zip.folder(`data/${id}/tags/items`)
        .file("generated.json",
            JSON.stringify(generateTag(id, project.items.map(i=>i.name)),null,2)
        );
};

function extractName(text, keyword) {
    const m = text.match(new RegExp(keyword + "\\s+(\\w+)"));
    return m ? m[1] : null;
};

function extractTool(text) {
    if (text.includes("sword")) return "sword";
    if (text.includes("pickaxe")) return "pickaxe";
    if (text.includes("axe")) return "axe";
    if (text.includes("shovel")) return "shovel";
    return "item";
};

function addPrompt() {
    const text = document.getElementById("prompt").value.trim();
    if (!text) return alert("Write something first!");
    parsePrompt(text);
    document.getElementById("prompt").value = "";
    alert("Added to project!");
};

function updatePreview() {
    const div = document.getElementById("preview");
    div.innerHTML = "";

    project.items.forEach(i => {
        const img = document.createElement("img");
        img.src = "data:image/png;base64," + getCanvasPNG();
        img.title = i.name;
        img.style.width = "64px";
        img.style.imageRendering = "pixelated";
        div.appendChild(img);
    });
};

function extractStats(text) {
    return {
        damage: extractNumber(text, /(\d+)\s*damage/, 5),
        speed: extractNumber(text, /(fast|slow|\d+(\.\d+)?)/, 1.6),
        level: extractNumber(text, /level\s*(\d+)/, 2)
    };
};

function extractDrops(text) {
    const m = text.match(/drops?\s+(\w+)/);
    return m ? m[1] : null;
};

function generateLootTable(id, block) {
    return {
        type: "minecraft:block",
        pools: [{
            rolls: 1,
            entries: [{
                type: "minecraft:item",
                name: block.drops
                    ? `minecraft:${block.drops}`
                    : `${id}:${block.name}`
            }]
        }]
    };
};

function generateTag(id, entries) {
    return {
        replace: false,
        values: entries.map(e => `${id}:${e}`)
    };
};

function extractNumber(text, regex, fallback) {
    const m = text.match(regex);
    return m ? parseFloat(m[1]) || fallback : fallback;
};

function extractRecipe(text, result) {
    const m = text.match(/with\s+(\w+)/);
    return m ? m[1] : null;
};

function exportProject() {
    const zip = new JSZip();
    const type = document.getElementById("type").value;
    const name = document.getElementById("name").value || "project";
    const id = document.getElementById("id").value || "example";
    const loot = zip.folder(`data/${id}/loot_tables/blocks`);
        project.blocks.forEach(b => {
            loot.file(`${b.name}.json`,
                JSON.stringify(generateLootTable(id, b), null, 2));
        });
    const recipes = zip.folder(`data/${id}/recipes`);
        project.items.forEach(i => {
            if (i.recipe) {
                recipes.file(`${i.name}.json`,
                    JSON.stringify(generateRecipe(id, i.name, i.recipe), null, 2));
            }
        });

    const wantsHello = prompts.some(p => p.includes("hello") || p.includes("say"));
    const wantsItem = prompts.some(p => p.includes("item"));

    if (type === "resourcepack") {
        buildResourcePack(zip, id);
        finalize(zip, name + "_rp.zip");
};

    if (type === "fabric" || type === "forge" || type === "quilt") {
        if (type === "forge") buildForge(zip, id, name);
        if (type === "quilt") buildQuilt(zip, id, name);

    if (project.items.length || project.blocks.length) {
        buildResourcePack(zip, id);
    }

    finalize(zip, name + ".jar");
};


  /* ---------- DATAPACK ---------- */
    if (type === "datapack") {
        zip.file("pack.mcmeta", JSON.stringify({
            pack:{pack_format:15,description:"Generated Datapack"}
        },null,2));

        zip.folder(`data/${id}/functions`)
            .file("main.mcfunction",
                wantsHello ? "say Hello from datapack!" : "say Generated datapack");

        zip.folder("data/minecraft/tags/functions")
            .file("load.json", JSON.stringify({
                values:[`${id}:main`]
            },null,2));

        finalize(zip, name + ".zip");
    };

function buildForge(zip, id, name) {
    zip.folder(`src/main/java/${id}`)
        .file("ExampleMod.java",
`package ${id};

import net.minecraftforge.fml.common.Mod;

@Mod("${id}")
public class ExampleMod {
    public ExampleMod() {
        ${project.logs ? 'System.out.println("Forge mod loaded!");' : ''}
    }
}`);
};

function buildQuilt(zip, id, name) {
    zip.folder(`src/main/java/${id}`)
        .file("ExampleMod.java",
`package ${id};

import org.quiltmc.qsl.base.api.entrypoint.ModInitializer;

public class ExampleMod implements ModInitializer {
    @Override
    public void onInitialize() {
        ${project.logs ? 'System.out.println("Quilt mod loaded!");' : ''}
    }
}`);
};

  /* ---------- FABRIC MOD ---------- */
    if (type === "fabric") {
        zip.folder(`src/main/java/${id}`)
            .file("ExampleMod.java",
`package ${id};

import net.fabricmc.api.ModInitializer;

public class ExampleMod implements ModInitializer {
    @Override
    public void onInitialize() {
        ${wantsHello ? 'System.out.println("Hello from '+id+'!");' : ''}
    }
}`);

        zip.folder("src/main/resources")
            .file("fabric.mod.json", JSON.stringify({
                schemaVersion:1,
                id:id,
                name:name,
                version:"1.0.0",
                entrypoints:{main:[`${id}.ExampleMod`]},
                depends:{minecraft:"1.20.x"}
            },null,2));

        finalize(zip, name + ".jar");
    };

  /* ---------- RESOURCE PACK ---------- */
    if (type === "resourcepack") {
        zip.file("pack.mcmeta", JSON.stringify({
            pack:{pack_format:15,description:"Generated Resource Pack"}
    },null,2));

        addTexture(zip, id, () => finalize(zip, name + "_rp.zip"));
    };
};

function addTexture(zip, id, done) {
    const texFolder = zip.folder(`assets/${id}/textures/item`);
    const upload = document.getElementById("textureUpload").files[0];

    if (upload) {
        const reader = new FileReader();
        reader.onload = () => {
            texFolder.file("generated.png", reader.result.split(",")[1], {base64:true});
            done();
        };
        reader.readAsDataURL(upload);
    } else {
        texFolder.file("generated.png", getCanvasPNG(), {base64:true});
        done();
    };
}
