export function publicError(value:unknown):string{
 const message=typeof value==='string'?value:'Something went wrong. Please try again.';
 if(/row.level.security|violates.*policy|permission denied for (table|schema|function)/i.test(message))return 'This action is not available for your account. Check your permissions or contact support.';
 if(/supabase|postgres|SQLSTATE|PGRST|[a-z]+:\/\/|sb_secret_|sb_publishable_|eyJ[a-zA-Z0-9_-]{10}|stack trace|relation .*does not exist|column .*does not exist|EXPO_PUBLIC_/i.test(message))return 'This action could not be completed. Please try again or contact support.';
 return message;
}
