import type { Express } from "express";
import { storage } from "./storage";
import { insertFormSchema, insertFormSubmissionSchema, insertFormTemplateSchema } from "@shared/schema";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { getDynamicSupabaseClient } from "./utils/supabaseClient";
import { convertKeysToCamelCase, convertKeysToSnakeCase, parseJsonbFields, stringifyJsonbFields } from "./utils/caseConverter";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const uploadsDir = path.join(__dirname, "..", "client", "public", "uploads", "logos");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const uploadStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1E9);
    cb(null, "logo-" + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: uploadStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

export function registerRoutes(app: Express) {
  // Get all forms
  app.get("/api/forms", async (req, res) => {
    try {
      const supabaseUrl = req.headers['x-supabase-url'] as string;
      const supabaseKey = req.headers['x-supabase-key'] as string;
      
      const supabase = getDynamicSupabaseClient(supabaseUrl, supabaseKey);
      
      if (supabase) {
        console.log('🔍 [GET /api/forms] Buscando do Supabase...');
        
        const { data, error } = await supabase
          .from('forms')
          .select('*')
          .order('created_at', { ascending: false });
        
        if (error) {
          console.error('❌ [SUPABASE] Erro ao buscar forms:', error);
          throw error;
        }
        
        console.log(`📊 [SUPABASE] ${data?.length || 0} formulário(s) encontrado(s)`);
        
        const formattedData = (data || []).map((form: any) => {
          const camelForm = convertKeysToCamelCase(form);
          return parseJsonbFields(camelForm, ['questions', 'designConfig', 'scoreTiers']);
        });
        
        return res.json(formattedData);
      }
      
      console.log('🔍 [GET /api/forms] Buscando do PostgreSQL local...');
      const forms = await storage.getForms();
      res.json(forms);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get form by ID
  app.get("/api/forms/:id", async (req, res) => {
    try {
      const supabaseUrl = req.headers['x-supabase-url'] as string;
      const supabaseKey = req.headers['x-supabase-key'] as string;
      
      const supabase = getDynamicSupabaseClient(supabaseUrl, supabaseKey);
      
      if (supabase) {
        console.log('🔍 [GET /api/forms/:id] Buscando do Supabase...');
        
        const { data, error } = await supabase
          .from('forms')
          .select('*')
          .eq('id', req.params.id)
          .single();
        
        if (error) {
          if (error.code === 'PGRST116') {
            return res.status(404).json({ error: "Form not found" });
          }
          throw error;
        }
        
        const camelData = convertKeysToCamelCase(data);
        const parsedData = parseJsonbFields(camelData, ['questions', 'designConfig', 'scoreTiers']);
        
        return res.json(parsedData);
      }
      
      const form = await storage.getFormById(req.params.id);
      if (!form) {
        return res.status(404).json({ error: "Form not found" });
      }
      res.json(form);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Create form
  app.post("/api/forms", async (req, res) => {
    try {
      const supabaseUrl = req.headers['x-supabase-url'] as string;
      const supabaseKey = req.headers['x-supabase-key'] as string;
      
      const supabase = getDynamicSupabaseClient(supabaseUrl, supabaseKey);
      
      if (supabase) {
        console.log('📝 [POST /api/forms] Salvando no Supabase...');
        
        const snakeData = convertKeysToSnakeCase(req.body);
        const stringifiedData = stringifyJsonbFields(snakeData, ['questions', 'design_config', 'score_tiers']);
        
        const { data, error } = await supabase
          .from('forms')
          .insert(stringifiedData)
          .select()
          .single();
        
        if (error) {
          console.error('❌ [SUPABASE] Erro ao criar form:', error);
          throw error;
        }
        
        console.log('✅ [SUPABASE] Formulário criado com sucesso!');
        
        const camelData = convertKeysToCamelCase(data);
        const parsedData = parseJsonbFields(camelData, ['questions', 'designConfig', 'scoreTiers']);
        
        return res.status(201).json(parsedData);
      }
      
      console.log('📝 [POST /api/forms] Salvando no PostgreSQL local...');
      const validatedData = insertFormSchema.parse(req.body);
      const form = await storage.createForm(validatedData);
      res.status(201).json(form);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Update form
  app.patch("/api/forms/:id", async (req, res) => {
    try {
      const supabaseUrl = req.headers['x-supabase-url'] as string;
      const supabaseKey = req.headers['x-supabase-key'] as string;
      
      const supabase = getDynamicSupabaseClient(supabaseUrl, supabaseKey);
      
      if (supabase) {
        console.log('📝 [PATCH /api/forms/:id] Atualizando no Supabase...');
        
        const updateData = convertKeysToSnakeCase(req.body);
        const stringifiedData = stringifyJsonbFields(updateData, ['questions', 'design_config', 'score_tiers']);
        stringifiedData.updated_at = new Date().toISOString();
        
        const { data, error } = await supabase
          .from('forms')
          .update(stringifiedData)
          .eq('id', req.params.id)
          .select()
          .single();
        
        if (error) throw error;
        
        console.log('✅ [SUPABASE] Formulário atualizado com sucesso!');
        
        const camelData = convertKeysToCamelCase(data);
        const parsedData = parseJsonbFields(camelData, ['questions', 'designConfig', 'scoreTiers']);
        
        return res.json(parsedData);
      }
      
      const form = await storage.updateForm(req.params.id, req.body);
      res.json(form);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Delete form
  app.delete("/api/forms/:id", async (req, res) => {
    try {
      const supabaseUrl = req.headers['x-supabase-url'] as string;
      const supabaseKey = req.headers['x-supabase-key'] as string;
      
      const supabase = getDynamicSupabaseClient(supabaseUrl, supabaseKey);
      
      if (supabase) {
        console.log('🗑️ [DELETE /api/forms/:id] Deletando do Supabase...');
        
        const { error } = await supabase
          .from('forms')
          .delete()
          .eq('id', req.params.id);
        
        if (error) throw error;
        
        console.log('✅ [SUPABASE] Formulário deletado com sucesso!');
        return res.status(204).send();
      }
      
      await storage.deleteForm(req.params.id);
      res.status(204).send();
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get all submissions
  app.get("/api/submissions", async (req, res) => {
    try {
      const supabaseUrl = req.headers['x-supabase-url'] as string;
      const supabaseKey = req.headers['x-supabase-key'] as string;
      
      const supabase = getDynamicSupabaseClient(supabaseUrl, supabaseKey);
      
      if (supabase) {
        console.log('🔍 [GET /api/submissions] Buscando do Supabase...');
        
        const { data, error } = await supabase
          .from('form_submissions')
          .select('*')
          .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        console.log(`📊 [SUPABASE] ${data?.length || 0} submission(s) encontrada(s)`);
        
        const formattedData = (data || []).map((submission: any) => {
          const camelSubmission = convertKeysToCamelCase(submission);
          return parseJsonbFields(camelSubmission, ['answers']);
        });
        
        return res.json(formattedData);
      }
      
      const submissions = await storage.getAllSubmissions();
      res.json(submissions);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get form submissions
  app.get("/api/forms/:id/submissions", async (req, res) => {
    try {
      const supabaseUrl = req.headers['x-supabase-url'] as string;
      const supabaseKey = req.headers['x-supabase-key'] as string;
      
      const supabase = getDynamicSupabaseClient(supabaseUrl, supabaseKey);
      
      if (supabase) {
        console.log('🔍 [GET /api/forms/:id/submissions] Buscando do Supabase...');
        
        const { data, error } = await supabase
          .from('form_submissions')
          .select('*')
          .eq('form_id', req.params.id)
          .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        console.log(`📊 [SUPABASE] ${data?.length || 0} submission(s) encontrada(s)`);
        
        const formattedData = (data || []).map((submission: any) => {
          const camelSubmission = convertKeysToCamelCase(submission);
          return parseJsonbFields(camelSubmission, ['answers']);
        });
        
        return res.json(formattedData);
      }
      
      const submissions = await storage.getFormSubmissions(req.params.id);
      res.json(submissions);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Create form submission
  app.post("/api/submissions", async (req, res) => {
    try {
      const supabaseUrl = req.headers['x-supabase-url'] as string;
      const supabaseKey = req.headers['x-supabase-key'] as string;
      
      const supabase = getDynamicSupabaseClient(supabaseUrl, supabaseKey);
      
      if (supabase) {
        console.log('📝 [POST /api/submissions] Salvando no Supabase...');
        
        const snakeData = convertKeysToSnakeCase(req.body);
        const stringifiedData = stringifyJsonbFields(snakeData, ['answers']);
        
        const { data, error } = await supabase
          .from('form_submissions')
          .insert(stringifiedData)
          .select()
          .single();
        
        if (error) {
          console.error('❌ [SUPABASE] Erro ao criar submission:', error);
          throw error;
        }
        
        console.log('✅ [SUPABASE] Submission criada com sucesso!');
        
        const camelData = convertKeysToCamelCase(data);
        const parsedData = parseJsonbFields(camelData, ['answers']);
        
        return res.status(201).json(parsedData);
      }
      
      const validatedData = insertFormSubmissionSchema.parse(req.body);
      const submission = await storage.createFormSubmission(validatedData);
      res.status(201).json(submission);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Get all templates
  app.get("/api/templates", async (req, res) => {
    try {
      const templates = await storage.getFormTemplates();
      res.json(templates);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get template by ID
  app.get("/api/templates/:id", async (req, res) => {
    try {
      const template = await storage.getFormTemplateById(req.params.id);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }
      res.json(template);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Create template
  app.post("/api/templates", async (req, res) => {
    try {
      const validatedData = insertFormTemplateSchema.parse(req.body);
      const template = await storage.createFormTemplate(validatedData);
      res.status(201).json(template);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Upload logo
  app.post("/api/upload/logo", upload.single('logo'), (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }
      
      const logoUrl = `/uploads/logos/${req.file.filename}`;
      res.json({ url: logoUrl });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
}
