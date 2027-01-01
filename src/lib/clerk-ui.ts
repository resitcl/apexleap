import type { ComponentProps } from 'react'
import type { ClerkProvider } from '@clerk/nextjs'

type ProviderProps = ComponentProps<typeof ClerkProvider>

const CODE = 'Código'
const RESEND = '¿No te llegó? Enviar otro'
const HELP = {
  title: 'Pide ayuda',
  content: 'Escríbenos y te ayudaremos a recuperar el acceso a tu cuenta.',
  blockButton__emailSupport: 'Escribir un correo',
}

/**
 * Textos en español de lo que dibuja Clerk: entrar, crear la cuenta y «Mi cuenta». Están los de las
 * formas de entrar que usa la app (correo con contraseña o código, y Google); si en Clerk se activa
 * otra, como el teléfono, sus textos saldrán en inglés hasta agregarlos aquí.
 */
export const clerkTexts: ProviderProps['localization'] = {
  locale: 'es-CL',

  backButton: 'Volver',
  dividerText: 'o',
  formButtonPrimary: 'Continuar',
  formButtonPrimary__verify: 'Verificar',
  socialButtonsBlockButton: 'Continuar con {{provider|titleize}}',
  lastAuthenticationStrategy: 'La última que usaste',
  signInEnterPasswordTitle: 'Escribe tu contraseña',
  maintenanceMode: 'Estamos en mantención. Vuelve a intentarlo en unos minutos.',
  footerActionLink__useAnotherMethod: 'Entrar de otra forma',
  footerPageLink__help: 'Ayuda',
  footerPageLink__privacy: 'Privacidad',
  footerPageLink__terms: 'Términos',
  paginationButton__next: 'Siguiente',
  paginationButton__previous: 'Anterior',
  paginationRowText__displaying: 'Mostrando',
  paginationRowText__of: 'de',

  badge__default: 'Predeterminado',
  badge__primary: 'Principal',
  badge__requiresAction: 'Requiere atención',
  badge__thisDevice: 'Este equipo',
  badge__unverified: 'Sin verificar',
  badge__userDevice: 'Otro equipo',
  badge__you: 'Tú',

  formFieldAction__forgotPassword: '¿Olvidaste tu contraseña?',
  formFieldError__matchingPasswords: 'Las contraseñas coinciden.',
  formFieldError__notMatchingPasswords: 'Las contraseñas no coinciden.',
  formFieldError__verificationLinkExpired: 'El enlace venció. Pide uno nuevo.',
  formFieldHintText__optional: 'Opcional',
  // Al eliminar la cuenta hay que escribir exactamente este texto.
  formFieldInputPlaceholder__confirmDeletionUserAccount: 'Eliminar cuenta',
  formFieldInputPlaceholder__emailAddress: 'nombre@correo.cl',
  formFieldInputPlaceholder__firstName: 'Tu nombre',
  formFieldInputPlaceholder__lastName: 'Tu apellido',
  formFieldInputPlaceholder__password: 'Tu contraseña',
  formFieldInput__emailAddress_format: 'Ejemplo: nombre@correo.cl',
  formFieldLabel__confirmDeletion: 'Confirmación',
  formFieldLabel__confirmPassword: 'Repite la contraseña',
  formFieldLabel__currentPassword: 'Contraseña actual',
  formFieldLabel__emailAddress: 'Correo',
  formFieldLabel__firstName: 'Nombre',
  formFieldLabel__lastName: 'Apellido',
  formFieldLabel__newPassword: 'Contraseña nueva',
  formFieldLabel__password: 'Contraseña',
  formFieldLabel__signOutOfOtherSessions: 'Cerrar la sesión en los demás equipos',

  signIn: {
    start: {
      title: 'Inicia sesión',
      subtitle: 'Entra con el correo de tu cuenta.',
      actionText: '¿No tienes cuenta?',
      actionLink: 'Crear cuenta',
      actionLink__use_email: 'Usar mi correo',
    },
    password: {
      title: 'Escribe tu contraseña',
      subtitle: 'La de esta cuenta:',
      actionLink: 'Entrar de otra forma',
    },
    emailCode: {
      title: 'Revisa tu correo',
      subtitle: 'Te enviamos un código para entrar.',
      formTitle: CODE,
      resendButton: RESEND,
    },
    forgotPassword: {
      title: 'Cambia tu contraseña',
      subtitle: 'Te enviamos un código para cambiarla.',
      subtitle_email: 'Escribe el código que te enviamos por correo.',
      formTitle: CODE,
      resendButton: RESEND,
    },
    forgotPasswordAlternativeMethods: {
      title: '¿Olvidaste tu contraseña?',
      blockButton__resetPassword: 'Cambiar mi contraseña',
      label__alternativeMethods: 'O entra de otra forma',
    },
    resetPassword: {
      title: 'Crea una contraseña nueva',
      formButtonPrimary: 'Guardar contraseña',
      requiredMessage: 'Por seguridad, tienes que cambiar tu contraseña.',
      successMessage: 'Contraseña cambiada. Estamos iniciando tu sesión.',
    },
    passwordCompromised: { title: 'Cambia tu contraseña' },
    passwordPwned: { title: 'Cambia tu contraseña' },
    passwordUntrusted: { title: 'Cambia tu contraseña' },
    alternativeMethods: {
      title: 'Entra de otra forma',
      subtitle: '¿Problemas para entrar? Prueba con una de estas.',
      blockButton__emailCode: 'Enviar un código a {{identifier}}',
      blockButton__password: 'Usar mi contraseña',
      actionText: '¿No puedes usar ninguna?',
      actionLink: 'Pide ayuda',
      getHelp: HELP,
    },
    noAvailableMethods: {
      title: 'No puedes entrar',
      subtitle: 'Algo salió mal',
      message: 'Esta cuenta no tiene una forma de entrar disponible.',
    },
    accountSwitcher: {
      title: 'Elige una cuenta',
      subtitle: '¿Con cuál quieres seguir?',
      action__addAccount: 'Agregar cuenta',
      action__signOutAll: 'Cerrar sesión en todas',
    },
    newDeviceVerificationNotice: 'Es la primera vez que entras desde este equipo. Te pedimos este paso para proteger tu cuenta.',
  },

  signUp: {
    start: {
      title: 'Crea tu cuenta',
      subtitle: 'Completa tus datos para empezar.',
      actionText: '¿Ya tienes cuenta?',
      actionLink: 'Iniciar sesión',
      actionLink__use_email: 'Usar mi correo',
    },
    emailCode: {
      title: 'Verifica tu correo',
      subtitle: 'Escribe el código que te enviamos.',
      formTitle: CODE,
      formSubtitle: 'Escribe el código que te enviamos.',
      resendButton: RESEND,
    },
    continue: {
      title: 'Completa tus datos',
      subtitle: 'Es lo último que falta para crear tu cuenta.',
      actionText: '¿Ya tienes cuenta?',
      actionLink: 'Iniciar sesión',
    },
    restrictedAccess: {
      title: 'No se pueden crear cuentas',
      subtitle: 'El registro está cerrado por ahora. Si crees que deberías tener acceso, escríbenos.',
      actionText: '¿Ya tienes cuenta?',
      actionLink: 'Iniciar sesión',
      blockButton__emailSupport: 'Escribir un correo',
    },
  },

  taskResetPassword: {
    title: 'Cambia tu contraseña',
    subtitle: 'Tu cuenta necesita una contraseña nueva para seguir.',
    formButtonPrimary: 'Guardar contraseña',
    signOut: { actionText: 'Entraste como {{identifier}}', actionLink: 'Cerrar sesión' },
  },

  userButton: {
    action__manageAccount: 'Mi cuenta',
    action__signOut: 'Cerrar sesión',
    action__signOutAll: 'Cerrar sesión en todas',
    action__addAccount: 'Agregar cuenta',
    action__openUserMenu: 'Abrir el menú de tu cuenta',
    action__closeUserMenu: 'Cerrar el menú de tu cuenta',
  },

  userProfile: {
    mobileButton__menu: 'Menú',
    formButtonPrimary__add: 'Agregar',
    formButtonPrimary__continue: 'Continuar',
    formButtonPrimary__finish: 'Terminar',
    formButtonPrimary__remove: 'Quitar',
    formButtonPrimary__save: 'Guardar',
    formButtonReset: 'Cancelar',
    navbar: {
      title: 'Mi cuenta',
      description: 'Tus datos y cómo entras.',
      account: 'Perfil',
      security: 'Seguridad',
    },
    start: {
      headerTitle__account: 'Perfil',
      headerTitle__security: 'Seguridad',
      profileSection: { title: 'Nombre y foto', primaryButton: 'Editar' },
      emailAddressesSection: {
        title: 'Correos',
        primaryButton: 'Agregar correo',
        detailsAction__primary: 'Terminar de verificar',
        detailsAction__nonPrimary: 'Usar como principal',
        detailsAction__unverified: 'Verificar',
        destructiveAction: 'Quitar correo',
      },
      connectedAccountsSection: {
        title: 'Cuentas conectadas',
        primaryButton: 'Conectar cuenta',
        actionLabel__connectionFailed: 'Volver a conectar',
        actionLabel__reauthorize: 'Autorizar',
        subtitle__disconnected: 'Esta cuenta se desconectó.',
        subtitle__reauthorize: 'Cambiaron los permisos que necesita. Autorízala de nuevo para seguir usándola.',
        destructiveActionTitle: 'Quitar',
      },
      passwordSection: {
        title: 'Contraseña',
        primaryButton__setPassword: 'Crear contraseña',
        primaryButton__updatePassword: 'Cambiar contraseña',
      },
      activeDevicesSection: { title: 'Equipos con tu sesión abierta', destructiveAction: 'Cerrar sesión en este equipo' },
      dangerSection: { title: 'Eliminar cuenta', deleteAccountButton: 'Eliminar cuenta' },
    },
    profilePage: {
      title: 'Nombre y foto',
      imageFormTitle: 'Foto',
      imageFormSubtitle: 'Subir foto',
      imageFormDestructiveActionSubtitle: 'Quitar',
      fileDropAreaHint: 'Mejor si es cuadrada. Hasta 10 MB.',
      successMessage: 'Datos guardados.',
    },
    emailAddressPage: {
      title: 'Agregar correo',
      verifyTitle: 'Verificar correo',
      formHint: 'Te enviaremos un código para verificarlo.',
      emailCode: {
        formHint: 'Te enviaremos un código a este correo.',
        formTitle: CODE,
        formSubtitle: 'Escribe el código que enviamos a {{identifier}}',
        resendButton: RESEND,
        successMessage: '{{identifier}} quedó en tu cuenta.',
      },
      removeResource: {
        title: 'Quitar correo',
        messageLine1: 'Se quitará {{identifier}} de tu cuenta.',
        messageLine2: 'Ya no podrás entrar con ese correo.',
        successMessage: '{{emailAddress}} ya no está en tu cuenta.',
      },
    },
    connectedAccountPage: {
      title: 'Conectar cuenta',
      formHint: 'Elige cuál quieres conectar.',
      formHint__noAccounts: 'No hay más cuentas para conectar.',
      successMessage: 'Cuenta conectada.',
      removeResource: {
        title: 'Quitar cuenta conectada',
        messageLine1: 'Se quitará {{identifier}} de tu cuenta.',
        messageLine2: 'Ya no podrás entrar con ella.',
        successMessage: '{{connectedAccount}} ya no está en tu cuenta.',
      },
    },
    passwordPage: {
      title__set: 'Crear contraseña',
      title__update: 'Cambiar contraseña',
      checkboxInfoText__signOutOfOtherSessions: 'Conviene si alguien más conocía la anterior.',
      successMessage__set: 'Contraseña creada.',
      successMessage__update: 'Contraseña cambiada.',
      successMessage__signOutOfOtherSessions: 'Se cerró la sesión en los demás equipos.',
    },
    deletePage: {
      title: 'Eliminar cuenta',
      messageLine1: 'Pierdes el acceso a tu portal. Tu ficha y tus pagos se conservan.',
      messageLine2: 'No se puede deshacer.',
      actionDescription: 'Escribe «Eliminar cuenta» para seguir.',
      confirm: 'Eliminar cuenta',
    },
  },

  reverification: {
    password: {
      title: 'Confirma que eres tú',
      subtitle: 'Escribe tu contraseña actual para seguir.',
      actionLink: 'Confirmar de otra forma',
    },
    emailCode: {
      title: 'Confirma que eres tú',
      subtitle: 'Escribe el código que te enviamos por correo.',
      formTitle: CODE,
      resendButton: RESEND,
    },
    alternativeMethods: {
      title: 'Confirma de otra forma',
      subtitle: 'Elige una de estas.',
      blockButton__emailCode: 'Enviar un código a {{identifier}}',
      blockButton__password: 'Usar mi contraseña',
      actionText: '¿No puedes usar ninguna?',
      actionLink: 'Pide ayuda',
      getHelp: HELP,
    },
    noAvailableMethods: {
      title: 'No pudimos confirmar tu cuenta',
      subtitle: 'Algo salió mal',
      message: 'Esta cuenta no tiene una forma de confirmar disponible.',
    },
  },

  dates: {
    lastDay: "Ayer a las {{ date | timeString('es-CL') }}",
    next6Days: "El {{ date | weekday('es-CL','long') }} a las {{ date | timeString('es-CL') }}",
    nextDay: "Mañana a las {{ date | timeString('es-CL') }}",
    numeric: "{{ date | numeric('es-CL') }}",
    previous6Days: "El {{ date | weekday('es-CL','long') }} a las {{ date | timeString('es-CL') }}",
    sameDay: "Hoy a las {{ date | timeString('es-CL') }}",
  },

  unstable__errors: {
    form_identifier_not_found: 'No encontramos una cuenta con ese correo.',
    form_password_incorrect: 'La contraseña no es correcta.',
    form_password_validation_failed: 'La contraseña no es correcta.',
    form_password_or_identifier_incorrect: 'El correo o la contraseña no son correctos.',
    form_code_incorrect: 'El código no es correcto.',
    form_identifier_exists: 'Ya hay una cuenta con ese dato. Inicia sesión.',
    form_identifier_exists__email_address: 'Ya hay una cuenta con ese correo. Inicia sesión.',
    form_email_address_blocked: 'Ese correo no se puede usar. Prueba con otro.',
    form_param_format_invalid: 'Este dato no tiene el formato correcto.',
    form_param_format_invalid__email_address: 'Revisa el correo: no parece válido.',
    form_param_type_invalid: 'Revisa este dato.',
    form_param_type_invalid__email_address: 'Revisa el correo: no parece válido.',
    form_param_value_invalid: 'Revisa este dato.',
    form_param_nil: 'Falta completar este dato.',
    form_password_length_too_short: 'La contraseña debe tener al menos 8 caracteres.',
    form_password_size_in_bytes_exceeded: 'Esa contraseña es muy larga. Usa una más corta.',
    form_password_not_strong_enough: 'Esa contraseña es fácil de adivinar. Usa otra.',
    form_password_pwned: 'Esa contraseña apareció en una filtración de datos. Usa otra.',
    form_password_pwned__sign_in: 'Tu contraseña apareció en una filtración de datos. Cámbiala para entrar.',
    form_password_compromised__sign_in: 'Alguien más podría conocer tu contraseña. Entra de otra forma y cámbiala.',
    form_password_untrusted__sign_in: 'Alguien más podría conocer tu contraseña. Entra de otra forma y cámbiala.',
    form_new_password_matches_current: 'La contraseña nueva debe ser distinta de la actual.',
    external_account_not_found: 'Esa cuenta no está conectada. Entra con tu correo o crea una cuenta.',
    identification_deletion_failed: 'No puedes quitar tu única forma de entrar.',
    not_allowed_access: 'Ese correo no tiene acceso.',
    session_exists: 'Ya iniciaste sesión.',
    captcha_invalid: 'No pudimos confirmar que eres una persona. Recarga la página e inténtalo de nuevo.',
    captcha_unavailable: 'No pudimos confirmar que eres una persona. Recarga la página e inténtalo de nuevo.',
    avatar_file_size_exceeded: 'La foto pesa más de 10 MB. Elige una más liviana.',
    avatar_file_type_invalid: 'Sube una imagen JPG, PNG, GIF o WEBP.',
    passwordComplexity: {
      sentencePrefix: 'La contraseña debe tener',
      minimumLength: 'al menos {{length}} caracteres',
      maximumLength: 'menos de {{length}} caracteres',
      requireLowercase: 'una minúscula',
      requireUppercase: 'una mayúscula',
      requireNumbers: 'un número',
      requireSpecialCharacter: 'un símbolo',
    },
    zxcvbn: {
      goodPassword: 'La contraseña sirve.',
      notEnough: 'Esa contraseña es fácil de adivinar.',
      couldBeStronger: 'La contraseña sirve, pero sería más segura con más caracteres.',
    },
  },
}

/** Alto y letra de campos y botones. En celular, 44 px para el dedo y 16 px para que el iPhone no acerque la pantalla. */
const control = {
  minHeight: '2.5rem',
  fontSize: '0.90625rem',
  boxShadow: 'none',
  '@media (max-width: 767px)': { minHeight: '2.75rem', fontSize: '1rem' },
}
const outlined = { ...control, border: '1px solid var(--input)' }

/** Los mismos colores, letra y tamaños del resto de la app, incluido el color del club si lo hay. */
export const clerkLook: ProviderProps['appearance'] = {
  variables: {
    colorPrimary: 'var(--primary)',
    colorPrimaryForeground: 'var(--primary-foreground)',
    colorBackground: 'var(--card)',
    colorForeground: 'var(--foreground)',
    colorNeutral: 'var(--foreground)',
    colorMuted: 'var(--muted)',
    colorMutedForeground: 'var(--muted-foreground)',
    colorInput: 'var(--card)',
    colorInputForeground: 'var(--foreground)',
    colorRing: 'var(--ring)',
    colorDanger: 'var(--danger)',
    colorSuccess: 'var(--success)',
    colorWarning: 'var(--warning)',
    fontFamily: 'inherit',
    fontSize: '0.90625rem',
    borderRadius: 'var(--radius)',
  },
  elements: {
    cardBox: { border: 'none', borderRadius: 'var(--radius-2xl)', boxShadow: 'var(--light-sheet)' },
    card: { border: 'none', boxShadow: 'none' },
    footer: { background: 'var(--card)' },
    headerTitle: { fontSize: '1rem', fontWeight: 600 },
    formFieldInput: outlined,
    socialButtonsBlockButton: outlined,
    alternativeMethodsBlockButton: outlined,
    otpCodeFieldInput: { border: '1px solid var(--input)', boxShadow: 'none' },
    formButtonPrimary: { ...control, border: 'none', background: 'var(--primary)', '&::after': { display: 'none' } },
    buttonArrowIcon: { display: 'none' },
  },
}
