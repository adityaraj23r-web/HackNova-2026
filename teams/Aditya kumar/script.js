
const BASE_PATH = "sample-data/price-pulse/";

let products = [];
let competitors = [];
let sales = [];

const competitorNames = ["FarmRoot", "PureBasket", "DesiHarvest"];

// CSV reader
function parseCSV(text) {
    const lines = text.trim().split(/\r?\n/);

    return lines.slice(1).filter(line => line.trim()).map(line => {
        const values = [];
        let current = "";
        let insideQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];

            if (char === '"') {
                insideQuotes = !insideQuotes;
            } else if (char === "," && !insideQuotes) {
                values.push(current.trim());
                current = "";
            } else {
                current += char;
            }
        }

        values.push(current.trim());
        return values;
    });
}

// Load all three CSV files
async function loadData() {
    try {
        const [catalogueResponse, competitorResponse, salesResponse] =
            await Promise.all([
                fetch(BASE_PATH + "catalogue.csv"),
                fetch(BASE_PATH + "competitor_listings.csv"),
                fetch(BASE_PATH + "sales_history.csv")
            ]);

        if (!catalogueResponse.ok ||
            !competitorResponse.ok ||
            !salesResponse.ok) {
            throw new Error("CSV files could not be loaded.");
        }

        const [catalogueText, competitorText, salesText] =
            await Promise.all([
                catalogueResponse.text(),
                competitorResponse.text(),
                salesResponse.text()
            ]);

        // Catalogue
        products = parseCSV(catalogueText).map(c => ({
            sku: c[0],
            name: c[1],
            category: c[2],
            pack: Number(c[3]),
            unit: c[4],
            cost: Number(c[5]),
            price: Number(c[6]),
            stock: Number(c[7])
        }));

        // Competitor listings
        competitors = parseCSV(competitorText).map(c => ({
            name: c[0],
            title: c[1],
            pack: Number(c[2]),
            unit: c[3],
            price: Number(c[4]),
            inStock: c[5].toLowerCase() === "true",
            date: c[6]
        }));

        // Sales history
        sales = parseCSV(salesText).map(c => ({
            sku: c[0],
            month: c[1],
            unitsSold: Number(c[2]),
            price: Number(c[3])
        }));

        renderDashboard();

    } catch (error) {
        console.error(error);

        document.getElementById("productTable").innerHTML =
            `<tr><td colspan="6">
                Error loading CSV files. Check file names and Live Server.
            </td></tr>`;

        document.getElementById("competitorTable").innerHTML =
            `<tr><td colspan="7">Competitor data could not be loaded.</td></tr>`;
    }
}

// Currency formatter
function rupees(value) {
    return "₹" + Number(value).toFixed(2);
}

// Identify product from competitor listing
function getProductSKU(title) {
    const name = title.toLowerCase();

    if (name.includes("turmeric") || name.includes("haldi"))
        return "GL001";

    if (name.includes("jaggery") || name.includes("gud"))
        return "GL002";

    if (name.includes("groundnut oil") || name.includes("peanut oil"))
        return "GL003";

    if (name.includes("moong"))
        return "GL004";

    if (name.includes("honey"))
        return "GL005";

    if (name.includes("brown rice"))
        return "GL006";

    if (name.includes("ghee"))
        return "GL007";

    if (name.includes("oats"))
        return "GL008";

    return null;
}

// Calculate price per 100 g or 100 ml
function getUnitRate(price, pack) {
    if (!pack || pack <= 0) return 0;
    return (price / pack) * 100;
}

// Get competitor listings for a product
function getProductCompetitors(product) {
    return competitors.filter(c =>
        getProductSKU(c.title) === product.sku
    );
}

// Find lowest available competitor price
function getLowestCompetitor(product) {
    const available = getProductCompetitors(product)
        .filter(c => c.inStock && c.unit === product.unit);

    if (!available.length) return null;

    return available.reduce((lowest, current) =>
        getUnitRate(current.price, current.pack) <
        getUnitRate(lowest.price, lowest.pack)
            ? current
            : lowest
    );
}

// Product status
function getStatus(product) {
    if (product.stock < 100) return "Low Stock";
    if (product.price < product.cost) return "Loss Risk";
    return "Healthy";
}

// Dashboard statistics
function updateStats() {
    const total = products.length;

    const average = total
        ? products.reduce((sum, p) => sum + p.price, 0) / total
        : 0;

    const alerts = products.filter(p => {
        const lowest = getLowestCompetitor(p);

        const priceAlert = lowest &&
            getUnitRate(p.price, p.pack) >
            getUnitRate(lowest.price, lowest.pack);

        return p.stock < 100 || p.price < p.cost || priceAlert;
    }).length;

    document.getElementById("totalProducts").textContent = total;
    document.getElementById("averagePrice").textContent = rupees(average);
    document.getElementById("priceAlerts").textContent = alerts;
}

// Product table
function renderProducts(list = products) {
    const table = document.getElementById("productTable");

    table.innerHTML = list.map(p => {
        const status = getStatus(p);

        return `
            <tr>
                <td>${p.name}</td>
                <td>${p.category}</td>
                <td>${rupees(p.cost)}</td>
                <td>${rupees(p.price)}</td>
                <td>${p.stock}</td>
                <td>
                    <span class="status ${status.toLowerCase().replace(" ", "-")}">
                        ${status}
                    </span>
                </td>
            </tr>
        `;
    }).join("");
}

// Competitor table
function renderCompetitors() {
    const table = document.getElementById("competitorTable");

    table.innerHTML = products.map(p => {
        const listings = getProductCompetitors(p);

        const cells = competitorNames.map(name => {
            const matches = listings.filter(c =>
                c.name === name &&
                c.inStock &&
                c.unit === p.unit
            );

            if (!matches.length) {
                return "<td>Unavailable</td>";
            }

            const best = matches.reduce((a, b) =>
                getUnitRate(a.price, a.pack) <
                getUnitRate(b.price, b.pack) ? a : b
            );

            return `<td>${rupees(best.price)} / ${best.pack}${best.unit}</td>`;
        });

        const lowest = getLowestCompetitor(p);

        const recommendation = !lowest
            ? "No available listing"
            : getUnitRate(p.price, p.pack) >
              getUnitRate(lowest.price, lowest.pack)
                ? "Review Price"
                : "Price Competitive";

        const lowestText = lowest
            ? `${rupees(lowest.price)} / ${lowest.pack}${lowest.unit}`
            : "Unavailable";

        return `
            <tr>
                <td>${p.name}</td>
                <td>${rupees(p.price)} / ${p.pack}${p.unit}</td>
                ${cells.join("")}
                <td><strong>${lowestText}</strong></td>
                <td>${recommendation}</td>
            </tr>
        `;
    }).join("");
}

// Create Sales Analytics section
function createSalesSection() {
    if (document.getElementById("salesSection")) return;

    const section = document.createElement("section");
    section.id = "salesSection";
    section.className = "product-section";

    section.innerHTML = `
        <h2>📈 Sales Analytics</h2>
        <p>Monthly sales performance from September to November 2026.</p>
        <div id="salesSummary"></div>
        <div id="salesChart"></div>
    `;

    document.querySelector(".main-content").appendChild(section);
}

// Sales analytics
function renderSales() {
    const totals = {};

    sales.forEach(s => {
        totals[s.month] = (totals[s.month] || 0) + s.unitsSold;
    });

    const months = Object.keys(totals).sort();

    const maxSales = Math.max(...Object.values(totals), 1);

    document.getElementById("salesSummary").innerHTML = `
        <h3>Total Units Sold: ${
            sales.reduce((sum, s) => sum + s.unitsSold, 0)
        }</h3>
    `;

    document.getElementById("salesChart").innerHTML = months.map(month => {
        const percentage = (totals[month] / maxSales) * 100;

        return `
            <div style="margin:20px 0">
                <strong>${month}</strong>
                <span style="float:right">${totals[month]} units</span>
                <div style="background:#263653;height:18px;border-radius:8px;margin-top:8px">
                    <div style="
                        width:${percentage}%;
                        background:#38bdf8;
                        height:18px;
                        border-radius:8px">
                    </div>
                </div>
            </div>
        `;
    }).join("");
}

// Create Price Alerts section
function createAlertsSection() {
    if (document.getElementById("alertsSection")) return;

    const section = document.createElement("section");
    section.id = "alertsSection";
    section.className = "product-section";

    section.innerHTML = `
        <h2>⚠️ Price & Stock Alerts</h2>
        <div id="alertsList"></div>
    `;

    document.querySelector(".main-content").appendChild(section);
}

// Render alerts
function renderAlerts() {
    const alerts = [];

    products.forEach(p => {
        if (p.stock < 100) {
            alerts.push(`${p.name}: Low stock (${p.stock} units).`);
        }

        if (p.price < p.cost) {
            alerts.push(`${p.name}: Selling price is below cost price.`);
        }

        const lowest = getLowestCompetitor(p);

        if (lowest &&
            getUnitRate(p.price, p.pack) >
            getUnitRate(lowest.price, lowest.pack)) {
            alerts.push(`${p.name}: Competitor ${lowest.name} has a lower unit price.`);
        }
    });

    document.getElementById("alertsList").innerHTML =
        alerts.length
            ? alerts.map(a => `<p style="margin:12px 0">⚠️ ${a}</p>`).join("")
            : "<p>No current alerts.</p>";
}

// Render dashboard
function renderDashboard() {
    updateStats();
    renderProducts();
    renderCompetitors();

    createSalesSection();
    renderSales();

    createAlertsSection();
    renderAlerts();
}

// Product search
document.getElementById("searchInput").addEventListener("input", function () {
    const query = this.value.toLowerCase();

    const filtered = products.filter(p =>
        p.name.toLowerCase().includes(query) ||
        p.category.toLowerCase().includes(query) ||
        p.sku.toLowerCase().includes(query)
    );

    renderProducts(filtered);
});

// Refresh button
document.getElementById("refreshBtn").addEventListener("click", async function () {
    this.textContent = "↻ Refreshing...";
    await loadData();
    this.textContent = "↻ Refresh Data";
});

// Sidebar navigation
document.querySelectorAll(".sidebar nav a").forEach(link => {
    link.addEventListener("click", function (event) {
        event.preventDefault();

        document.querySelectorAll(".sidebar nav a")
            .forEach(a => a.classList.remove("active"));

        this.classList.add("active");

        const name = this.textContent.trim();

        const sections = {
            "Dashboard": null,
            "Products": ".product-section:not(#competitorAnalysis)",
            "Competitor Analysis": "#competitorAnalysis",
            "Sales Analytics": "#salesSection",
            "Price Alerts": "#alertsSection"
        };

        if (name === "Dashboard") {
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
        }

        const target = document.querySelector(sections[name]);

        if (target) {
            target.scrollIntoView({ behavior: "smooth" });
        }
    });
});

// Start application
loadData();
