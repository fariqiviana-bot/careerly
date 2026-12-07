/**
 * Lightweight Occupational Skill Synonym Dictionary for instant free ATS matching.
 * Each cluster maps a canonical skill label to recognized aliases/abbreviations/variants.
 */
export interface SkillSynonymCluster {
  canonical: string;
  aliases: string[];
}

export const SKILL_SYNONYM_CLUSTERS: SkillSynonymCluster[] = [
  // Software Engineering & Languages
  { canonical: "JavaScript", aliases: ["JS", "ECMAScript", "ES6", "ESNext", "Vanilla JS"] },
  { canonical: "TypeScript", aliases: ["TS", "Typed JavaScript"] },
  { canonical: "Python", aliases: ["Python3", "Py", "CPython"] },
  { canonical: "Go", aliases: ["Golang"] },
  { canonical: "C#", aliases: ["CSharp", "C-Sharp", ".NET C#"] },
  { canonical: "C++", aliases: ["CPP", "Modern C++"] },
  { canonical: "React", aliases: ["React.js", "ReactJS", "React 18", "React 19"] },
  { canonical: "Next.js", aliases: ["NextJS", "Next JS", "App Router"] },
  { canonical: "Node.js", aliases: ["NodeJS", "Node JS", "Express.js", "ExpressJS"] },
  { canonical: "HTML", aliases: ["HTML5", "Semantic HTML"] },
  { canonical: "CSS", aliases: ["CSS3", "SCSS", "Sass", "Tailwind", "Tailwind CSS"] },
  { canonical: "REST API", aliases: ["RESTful API", "RESTful Services", "REST APIs", "HTTP APIs", "Web APIs"] },
  { canonical: "GraphQL", aliases: ["Apollo GraphQL", "GQL"] },
  { canonical: "SQL", aliases: ["Structured Query Language", "T-SQL", "PL/SQL", "MySQL", "MariaDB"] },
  { canonical: "PostgreSQL", aliases: ["Postgres", "PGSQL", "PG", "Postgres DB"] },
  { canonical: "MongoDB", aliases: ["Mongo", "NoSQL Document DB"] },
  { canonical: "Redis", aliases: ["Upstash Redis", "In-Memory Cache", "Redis Cache"] },
  { canonical: "Prisma", aliases: ["Prisma ORM"] },

  // Cloud, DevOps & Infrastructure
  { canonical: "AWS", aliases: ["Amazon Web Services", "EC2", "S3", "Lambda", "AWS Cloud"] },
  { canonical: "GCP", aliases: ["Google Cloud", "Google Cloud Platform", "BigQuery"] },
  { canonical: "Azure", aliases: ["Microsoft Azure", "Azure Cloud"] },
  { canonical: "Docker", aliases: ["Containerization", "Docker Compose", "OCI Containers"] },
  { canonical: "Kubernetes", aliases: ["K8s", "EKS", "GKE", "AKS", "Helm"] },
  { canonical: "Terraform", aliases: ["Infrastructure as Code", "IaC", "OpenTofu"] },
  { canonical: "CI/CD", aliases: ["GitHub Actions", "GitLab CI", "Jenkins", "Continuous Integration", "Continuous Deployment", "Build Pipelines"] },
  { canonical: "Linux", aliases: ["Ubuntu", "Unix", "Bash", "Shell Scripting"] },
  { canonical: "Git", aliases: ["GitHub", "GitLab", "Version Control", "Bitbucket"] },
  { canonical: "Kafka", aliases: ["Apache Kafka", "Event Streaming", "Message Broker"] },

  // Data, AI & Bioinformatics
  { canonical: "Machine Learning", aliases: ["ML", "Predictive Modeling", "Statistical Learning", "Scikit-learn", "sklearn"] },
  { canonical: "Deep Learning", aliases: ["Neural Networks", "CNNs", "Transformers", "LLMs"] },
  { canonical: "AI", aliases: ["Artificial Intelligence", "Generative AI", "GenAI", "LLM Engineering"] },
  { canonical: "NLP", aliases: ["Natural Language Processing", "Text Mining", "RAG"] },
  { canonical: "PyTorch", aliases: ["Torch"] },
  { canonical: "TensorFlow", aliases: ["TF", "Keras"] },
  { canonical: "Data Analysis", aliases: ["Data Analytics", "Quantitative Analysis", "Exploratory Data Analysis", "EDA", "Pandas", "NumPy"] },
  { canonical: "Data Visualization", aliases: ["Dashboards", "BI Reporting", "Matplotlib", "Seaborn", "D3.js"] },
  { canonical: "Power BI", aliases: ["PowerBI", "DAX"] },
  { canonical: "Tableau", aliases: ["Tableau Desktop", "Tableau Server"] },
  { canonical: "Spark", aliases: ["Apache Spark", "PySpark"] },
  { canonical: "Snowflake", aliases: ["Cloud Data Warehouse", "Snowflake DB"] },
  { canonical: "Bioinformatics", aliases: ["Computational Biology", "Biocomputing", "Omics Analysis"] },
  { canonical: "RNA-seq", aliases: ["Bulk RNA-Seq", "Transcriptomics", "scRNA-seq", "Differential Expression", "DESeq2", "edgeR"] },
  { canonical: "NGS", aliases: ["Next-Generation Sequencing", "High-Throughput Sequencing", "Whole-Exome Sequencing", "WES", "WGS"] },
  { canonical: "Biostatistics", aliases: ["Statistical Modeling", "Hypothesis Testing", "Survival Analysis", "Bioconductor"] },
  { canonical: "Nextflow", aliases: ["Snakemake", "Bioinformatics Pipelines", "Workflow Orchestration"] },
  { canonical: "Excel", aliases: ["Microsoft Excel", "MS Excel", "Spreadsheets", "Pivot Tables", "VLOOKUP", "Excel VBA"] },

  // Product, Design & Growth
  { canonical: "Figma", aliases: ["Figma Prototyping", "Auto Layout", "Design Handoff"] },
  { canonical: "Design Systems", aliases: ["Component Libraries", "UI Kits", "Design Tokens"] },
  { canonical: "UX Design", aliases: ["User Experience", "Interaction Design", "IxD", "Information Architecture"] },
  { canonical: "UI Design", aliases: ["User Interface", "Visual Design", "Interface Design"] },
  { canonical: "User Research", aliases: ["UX Research", "Customer Discovery", "User Interviews"] },
  { canonical: "Usability Testing", aliases: ["User Testing", "Heuristic Evaluation"] },
  { canonical: "Product Strategy", aliases: ["Product Management", "Product Discovery", "Go-To-Market", "GTM"] },
  { canonical: "Roadmapping", aliases: ["Product Roadmap", "Backlog Prioritization", "OKRs"] },
  { canonical: "A/B Testing", aliases: ["Experimentation", "Split Testing", "Conversion Optimization", "CRO"] },
  { canonical: "Agile", aliases: ["Agile Methodology", "Kanban", "Sprint Planning"] },
  { canonical: "Scrum", aliases: ["Scrum Master", "Agile Scrum"] },
  { canonical: "Jira", aliases: ["Atlassian Jira", "Linear", "Issue Tracking"] },
  { canonical: "SEO", aliases: ["Search Engine Optimization", "Technical SEO", "Organic Search"] },
  { canonical: "SEM", aliases: ["Paid Search", "Google Ads", "PPC"] },
  { canonical: "Google Analytics", aliases: ["GA4", "Web Analytics", "Mixpanel", "Amplitude"] },
  { canonical: "CRM", aliases: ["Customer Relationship Management", "HubSpot CRM", "Salesforce CRM"] },
  { canonical: "Salesforce", aliases: ["SFDC", "Apex", "Salesforce Lightning"] },

  // Finance, Accounting & Operations
  { canonical: "Financial Modeling", aliases: ["DCF Modeling", "Valuation Modeling", "3-Statement Modeling"] },
  { canonical: "Forecasting", aliases: ["Financial Forecasting", "FP&A", "Variance Analysis"] },
  { canonical: "Budgeting", aliases: ["Budget Management", "Cost Control", "OpEx/CapEx"] },
  { canonical: "P&L Management", aliases: ["Profit & Loss", "Profit and Loss", "P&L Ownership"] },
  { canonical: "GAAP", aliases: ["US GAAP", "Generally Accepted Accounting Principles"] },
  { canonical: "IFRS", aliases: ["International Financial Reporting Standards"] },
  { canonical: "SAP", aliases: ["SAP ERP", "SAP S/4HANA", "SAP FICO"] },
  { canonical: "KYC", aliases: ["Know Your Customer", "Customer Due Diligence", "CDD"] },
  { canonical: "AML", aliases: ["Anti-Money Laundering", "Financial Crime Compliance", "Sanctions Screening"] },
  { canonical: "Supply Chain", aliases: ["Supply Chain Management", "SCM", "Logistics", "Inventory Optimization", "Procurement"] },
  { canonical: "Six Sigma", aliases: ["Lean Six Sigma", "Green Belt", "Black Belt", "DMAIC"] },
  { canonical: "Project Management", aliases: ["Program Management", "PMP", "Delivery Management", "PMO"] },

  // Healthcare & Clinical
  { canonical: "Epic EHR", aliases: ["Epic", "Electronic Health Records", "EHR", "EMR"] },
  { canonical: "HIPAA", aliases: ["HIPAA Compliance", "Patient Privacy", "PHI Security"] },
  { canonical: "Acute Care", aliases: ["Critical Care", "ICU", "Emergency Care", "Inpatient Care"] },
  { canonical: "Clinical Trials", aliases: ["GCP", "Good Clinical Practice", "Clinical Research", "IRB"] },
  { canonical: "Patient Advocacy", aliases: ["Patient Care", "Patient Education", "Care Coordination"] },

  // Soft & Leadership Skills
  { canonical: "Leadership", aliases: ["Team Leadership", "People Management", "Technical Leadership", "Executive Leadership"] },
  { canonical: "Cross-Functional Collaboration", aliases: ["Cross-Functional Teamwork", "Stakeholder Alignment", "Interdisciplinary Collaboration"] },
  { canonical: "Stakeholder Management", aliases: ["Executive Communication", "Client Management", "Partner Alignment"] },
  { canonical: "Communication", aliases: ["Written Communication", "Verbal Communication", "Executive Presentations"] },
  { canonical: "Problem Solving", aliases: ["Root Cause Analysis", "Troubleshooting", "Analytical Thinking"] },
  { canonical: "Strategic Planning", aliases: ["Strategic Thinking", "Long-Term Planning", "Business Strategy"] },
  { canonical: "Mentoring", aliases: ["Coaching", "Onboarding", "Team Development"] },
];

const SYNONYM_LOOKUP = new Map<string, string[]>();

for (const cluster of SKILL_SYNONYM_CLUSTERS) {
  const allTerms = Array.from(new Set([cluster.canonical, ...cluster.aliases]));
  for (const term of allTerms) {
    const key = term.toLowerCase();
    const existing = SYNONYM_LOOKUP.get(key) || [];
    SYNONYM_LOOKUP.set(key, Array.from(new Set([...existing, ...allTerms])));
  }
}

export function getSkillSynonyms(keyword: string): string[] {
  const key = String(keyword || "").trim().toLowerCase();
  if (!key) return [];
  return SYNONYM_LOOKUP.get(key) || [keyword.trim()];
}

export function findMatchingResumeTerm(
  resumeText: string,
  jdKeyword: string,
  hasWholeKeywordFn: (text: string, kw: string) => boolean
): { matched: boolean; exact: boolean; matchedTerm: string | null } {
  if (hasWholeKeywordFn(resumeText, jdKeyword)) {
    return { matched: true, exact: true, matchedTerm: jdKeyword };
  }
  const synonyms = getSkillSynonyms(jdKeyword);
  for (const alt of synonyms) {
    if (alt.toLowerCase() === jdKeyword.toLowerCase()) continue;
    if (hasWholeKeywordFn(resumeText, alt)) {
      return { matched: true, exact: false, matchedTerm: alt };
    }
  }
  return { matched: false, exact: false, matchedTerm: null };
}