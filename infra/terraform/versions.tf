terraform {
  required_version = ">= 1.17.2"

  required_providers {
    vultr = {
      source  = "vultr/vultr"
      version = "2.34.0"
    }
  }
}
