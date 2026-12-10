resource "vultr_instance" "web" {
  plan   = "vc2-1c-1gb"
  region = "sgp"
  os_id  = 2284

  label    = "family-tree"
  hostname = "family-tree"
}
